import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname, join, posix, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CHECKS, runCheck } from '../../../checks/src/index.mjs';
import { BASELINED, key, readBaseline, writeBaseline } from '../../../checks/src/baseline.mjs';
import { pinActions } from '../ci.mjs';
import { LANGUAGES, slug } from '../project.mjs';
import { detect, listFiles } from './detect.mjs';
import { TEXT } from './i18n.mjs';

const TOOLING = fileURLToPath(new URL('../../../', import.meta.url));
const TEMPLATES = fileURLToPath(new URL('../../templates/', import.meta.url));
const QUIPU_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

export const MANIFEST = '.quipu/manifest.json';
export const ANSWERS = '.quipu/answers.json';
export const REPORT = '.quipu/adoption-report.md';
export const BASELINE = '.quipu/baseline.json';
export const VENDOR = '.quipu/tooling';
export const CHECK_CMD = `node ${VENDOR}/checks/bin/quipu-check.mjs`;
const START = '<!-- quipu:start -->';
const END = '<!-- quipu:end -->';
const KIND_OPTIONS = ['service', 'app', 'package', 'tooling', 'infra', 'skip'];
const TYPE_OPTIONS = ['api', 'worker', 'scheduled-job'];
const FOLDER = { service: 'services', app: 'apps', package: 'packages', tooling: 'tooling', infra: 'infra' };
const HEADINGS = {
  en: ['Context', 'Decision', 'Consequences'],
  'pt-BR': ['Contexto', 'Decisão', 'Consequências'],
  es: ['Contexto', 'Decisión', 'Consecuencias'],
};

const sha = (text) => createHash('sha256').update(text).digest('hex');
const today = () => new Date().toISOString().slice(0, 10);
const readText = (root, path) => (existsSync(join(root, path)) ? readFileSync(join(root, path), 'utf8') : null);
const json = (data) => `${JSON.stringify(data, null, 2)}\n`;

function write(root, path, content) {
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function defaultBranch(root) {
  for (const args of [['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], ['branch', '--show-current']]) {
    try {
      const out = execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (out) return out.replace(/^origin\//, '');
    } catch {
      // try the next one
    }
  }
  return 'main';
}

/** Where the documentation goes; `docsDir` moves it when `architecture/` or `manual/` is taken. */
function layout(docsDir = '.') {
  const at = (p) => (docsDir === '.' ? p : posix.join(docsDir, p));
  return {
    architectureDir: at('architecture'),
    manualDir: at('manual'),
    maps: { architecture: at('architecture/_meta/map.yaml'), manual: at('manual/_meta/map.yaml') },
    featuresFile: at('product/features.json'),
  };
}

/** Questions for what the files do not state; answers already given are kept. */
export function buildQuestions(detection, lang, previous = []) {
  const t = TEXT[lang].q;
  const old = new Map(previous.map((q) => [q.id, q]));
  const out = [];
  for (const u of detection.units) {
    if (u.kind?.confidence !== 'detected') {
      out.push({ id: `kind:${u.path}`, question: t.kind(u.path), options: KIND_OPTIONS, suggested: u.kind?.value ?? null, evidence: u.kind?.evidence ?? u.manifest, answer: old.get(`kind:${u.path}`)?.answer ?? null });
    }
    // The service type is never stated by the files: it is always asked, with a suggestion when
    // the dependencies give one. Asked only once the unit is known to be a service.
    if (resolveKind(u, out, false) === 'service') {
      out.push({ id: `type:${u.path}`, question: t.type(u.path), options: TYPE_OPTIONS, suggested: u.type?.value ?? null, evidence: u.type?.evidence ?? u.manifest, answer: old.get(`type:${u.path}`)?.answer ?? null });
    }
  }
  return out;
}

/** Builds the questions and, with `acceptSuggestions`, answers each one with its suggestion. */
function questionsFor(detection, lang, previous, acceptSuggestions) {
  let questions = buildQuestions(detection, lang, previous);
  if (!acceptSuggestions) return questions;
  // Twice: accepting "service" for a unit opens the question of its type.
  for (let i = 0; i < 2; i++) {
    for (const q of questions) if (!q.answer && q.suggested) q.answer = q.suggested;
    questions = buildQuestions(detection, lang, questions);
  }
  for (const q of questions) if (!q.answer && q.suggested) q.answer = q.suggested;
  return questions;
}

function answerOf(questions, id, acceptSuggestions) {
  const q = questions.find((x) => x.id === id);
  if (!q) return undefined;
  if (q.answer && q.options.includes(q.answer)) return q.answer;
  return acceptSuggestions && q.suggested ? q.suggested : null;
}

function resolveKind(unit, questions, acceptSuggestions) {
  if (unit.kind?.confidence === 'detected') return unit.kind.value;
  return answerOf(questions, `kind:${unit.path}`, acceptSuggestions);
}

/** The workspace entries for quipu.config.json: only what is stated or answered. */
export function workspaceEntries(detection, questions, { acceptSuggestions = false } = {}) {
  const entries = [];
  for (const u of detection.units) {
    const kind = resolveKind(u, questions, acceptSuggestions);
    if (!kind || kind === 'skip') continue;
    const entry = { path: u.path, kind };
    if (kind === 'service') {
      const type = answerOf(questions, `type:${u.path}`, acceptSuggestions);
      if (type) entry.type = type;
    }
    if (Object.keys(u.tasks).length) entry.tasks = u.tasks;
    entries.push(entry);
  }
  return entries;
}

function docPathFor(docs, entry) {
  const name = entry.path === '.' ? 'root' : slug(entry.path.replace(/\//g, '-'));
  return `${docs.architectureDir}/${FOLDER[entry.kind]}/${name}.md`;
}

/** What a document of a unit watches: its folder, or the root's own code folders. */
function sourcesFor(root, entry, units) {
  if (entry.path !== '.') return [`${entry.path}/**`];
  const others = units.filter((u) => u.path !== '.').map((u) => u.path.split('/')[0]);
  const tops = new Set();
  for (const f of listFiles(root)) {
    const [top, ...rest] = f.split('/');
    if (!rest.length || top.startsWith('.') || others.includes(top) || ['docs', 'architecture', 'manual', 'product'].includes(top)) continue;
    if (/\.(ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|rb|php|cs|vue|svelte|sql|tf)$/.test(f)) tops.add(top);
  }
  return tops.size ? [...tops].sort().map((t) => `${t}/**`) : ['**'];
}

function architectureDoc(lang, entry) {
  return readFileSync(join(TEMPLATES, 'docs', lang, 'architecture-workspace.md'), 'utf8')
    .replace(/\{\{name\}\}/g, entry.path === '.' ? 'root' : entry.path).replace(/\{\{kind\}\}/g, entry.kind);
}

function mapHeader(what) {
  return `# Docs map: each ${what} document and the code it describes.\n# Checked by quipu-check docs-map and docs-drift. Only "- doc:" and "sources: [..]" lines.\nversion: 1\nsections:\n`;
}

function mapEntry(doc, sources) {
  return `  - doc: ${doc}\n    sources: [${sources.join(', ')}]\n`;
}

function projectDocsReadme(lang, what, docs) {
  return readFileSync(join(TEMPLATES, 'project-docs', lang, what, 'README.md'), 'utf8')
    .replaceAll('architecture/_meta/map.yaml', docs.maps.architecture)
    .replaceAll('manual/_meta/map.yaml', docs.maps.manual)
    .replaceAll('product/features.json', docs.featuresFile);
}

function adrDirFor(detection, docs) {
  const numbered = detection.adrs.find((a) => a.format === 'numbered');
  return numbered ? numbered.dir : `${docs.architectureDir}/decisions`;
}

function nextAdrNumber(root, adrDir) {
  const dir = join(root, adrDir);
  const used = existsSync(dir) ? readdirSync(dir).map((f) => Number(f.match(/^(\d{4})-/)?.[1] ?? 0)) : [];
  return String(Math.max(0, ...used) + 1).padStart(4, '0');
}

function adrText(lang, id, level, baselineCount) {
  const t = TEXT[lang].adr;
  const [context, decision, consequences] = HEADINGS[lang];
  const head = readFileSync(join(TEMPLATES, 'docs', lang, 'adr.md'), 'utf8').split('\n## ')[0]
    .replace('{{id}}', id).replace('{{title}}', t.title(level)).replace('{{date}}', today());
  return `${head.trimEnd()}\n\n## ${context}\n\n${t.context}\n\n## ${decision}\n\n${t.decision(level, t.levels[level])}\n\n${t.baseline(baselineCount)}\n\n${t.detected}\n\n## ${consequences}\n\n${t.consequences}\n`;
}

function block(content) {
  return `${START}\n${content.trim()}\n${END}\n`;
}

/** Adds a marked block to a file, or creates the file. Returns how to undo it. */
function addBlock(root, path, content) {
  const existing = readText(root, path);
  if (existing === null) {
    write(root, path, block(content));
    return { file: path, created: true };
  }
  if (existing.includes(START)) return null;
  write(root, path, `${existing.replace(/\n*$/, '\n')}\n${block(content)}`);
  return { file: path, created: false };
}

function removeBlock(root, path) {
  const text = readText(root, path);
  if (text === null) return;
  const re = new RegExp(`\\n?${START}[\\s\\S]*?${END}\\n?`);
  const next = text.replace(re, '');
  if (!next.trim()) rmSync(join(root, path));
  else writeFileSync(join(root, path), next.replace(/\n*$/, '\n'));
}

/**
 * Copies Quipu's checks and CLI into the repository. When the CLI running is that copy (an
 * update run from inside the repository), there is nothing newer to copy and it is left alone.
 */
function vendor(root) {
  const dest = join(root, VENDOR);
  if (resolvePath(TOOLING) === resolvePath(dest)) return false;
  rmSync(dest, { recursive: true, force: true });
  // TOOLING ends with a separator: keep it so the first folder name is matched too.
  const skip = (src) => !/[\\/](test|node_modules|\.turbo)([\\/]|$)/.test(src.slice(TOOLING.length - 1));
  for (const pkg of ['checks', 'cli']) cpSync(join(TOOLING, pkg), join(dest, pkg), { recursive: true, filter: skip });
  for (const f of ['LICENSE', 'NOTICE']) if (existsSync(join(QUIPU_ROOT, f))) cpSync(join(QUIPU_ROOT, f), join(dest, f));
  writeFileSync(join(dest, 'README.md'), `# Quipu tooling\n\nA copy of Quipu's checks and CLI, kept in the repository so the gate runs with Node alone and\nthe version is reviewed like any other change. Refresh it by running \`quipu adopt --update\` from a newer Quipu checkout; do not edit it.\nLicensed under Apache-2.0 (see LICENSE).\n`);
}

/** The findings as the rules see them, before levels and baseline. */
function rawFindings(root) {
  return CHECKS.filter((c) => BASELINED.has(c)).flatMap((c) => runCheck(c, root, { raw: true }));
}

function reportText(lang, detection, questions, entries, baselineList, level) {
  const t = TEXT[lang].report;
  const L = (list) => (list.length ? list.join(', ') : t.none);
  const status = (u) => {
    if (entries.some((e) => e.path === u.path)) return t.configured;
    return questions.some((q) => q.id === `kind:${u.path}` && q.answer === 'skip') ? t.skipped : t.question;
  };
  const fmt = (f) => (f ? `${f.value} (${f.confidence === 'detected' ? '✓' : '?'} \`${f.evidence}\`)` : '—');
  const lines = [
    `# ${t.title}`, '', t.intro, '', t.level(level, TEXT[lang].adr.levels[level]), '',
    `## ${t.found}`, '',
    `- ${t.languages}: ${L(detection.languages.map((l) => `${l.name} (${l.count})`))}`,
    `- ${t.managers}: ${L(detection.packageManagers.map((m) => `${m.value} (\`${m.evidence}\`)`))}`,
    `- ${t.monorepo}: ${L(detection.monorepo.map((m) => `${m.value} (\`${m.evidence}\`)`))}`,
    `- ${t.ci}: ${L(detection.ci.map((c) => `\`${c}\``))}`,
    `- ${t.infra}: OpenTofu/Terraform ${detection.infra.tofu.length}, compose ${detection.infra.compose.length}, Dockerfile ${detection.infra.dockerfiles.length}, Kubernetes ${detection.infra.kubernetes}, serverless ${detection.infra.serverless.length}`,
    `- ${t.adrs}: ${L(detection.adrs.map((a) => `\`${a.dir}\` (${a.count}, ${a.format})`))}`,
    `- ${t.agents}: ${L(detection.agents.map((a) => `\`${a}\``))}`,
    '', `### ${t.units}`, '', t.unitHead, '|---|---|---|---|---|---|',
    ...detection.units.map((u) => {
      const tasks = [...new Set([...u.scripts.filter((s) => ['lint', 'typecheck', 'test', 'test:integration', 'security', 'build'].includes(s)), ...Object.keys(u.tasks)])];
      return `| \`${u.path}\` | ${fmt(u.kind)} | ${fmt(u.type)} | ${tasks.join(', ') || '—'} | ${u.tests} | ${status(u)} |`;
    }),
  ];
  if (detection.graphify) lines.push('', t.graphify(detection.graphify));
  lines.push('', `## ${t.questions}`, '');
  const open = questions.filter((q) => !q.answer);
  if (!open.length) lines.push(t.noQuestions);
  else {
    for (const q of open) lines.push(`- \`${q.id}\`: ${q.question}${q.suggested ? ` → **${q.suggested}?** (\`${q.evidence}\`)` : ''}`);
    lines.push('', t.howAnswer);
  }
  const total = baselineList.reduce((n, e) => n + (e.count ?? 1), 0);
  lines.push('', `## ${t.baseline}`, '', t.baselineIntro(total));
  if (baselineList.some((e) => e.check === 'secrets')) lines.push('', t.secretsFirst);
  const byCheck = new Map();
  for (const e of baselineList) byCheck.set(e.check, (byCheck.get(e.check) ?? 0) + (e.count ?? 1));
  if (byCheck.size) {
    lines.push('', t.byCheck, '|---|---|', ...[...byCheck].sort((a, b) => (a[0] === 'secrets' ? -1 : b[0] === 'secrets' ? 1 : b[1] - a[1])).map(([c, n]) => `| ${c} | ${n} |`));
  }
  lines.push('', `## ${t.next}`, '', ...t.steps.map((s, i) => `${i + 1}. ${s}`), '');
  return lines.join('\n');
}

function loadManifest(root) {
  const text = readText(root, MANIFEST);
  return text ? JSON.parse(text) : null;
}

function track(manifest, root, path, role) {
  const content = readText(root, path);
  const entry = { path, role, sha256: sha(content ?? '') };
  const i = manifest.files.findIndex((f) => f.path === path);
  if (i >= 0) manifest.files[i] = entry;
  else manifest.files.push(entry);
}

/**
 * `quipu adopt`: applies Quipu to a repository that already has code, without moving or rewriting
 * it. Only new files are written, plus one marked block in AGENTS.md (and CLAUDE.md); everything
 * is listed in .quipu/manifest.json so that `--undo` removes exactly what was added.
 */
export function adopt(root, { level = 1, lang = 'en', docsDir = '.', acceptSuggestions = false, dryRun = false, resolve } = {}) {
  if (!LANGUAGES.includes(lang)) throw new Error(`--lang must be one of: ${LANGUAGES.join(', ')}`);
  if (![0, 1, 2].includes(level)) throw new Error('--level must be 0, 1 or 2 (level 3 needs an empty baseline: raise it later with an ADR)');
  if (existsSync(join(root, MANIFEST))) throw new Error('Quipu was already adopted here: use "quipu adopt --update" or "quipu adopt --undo"');
  if (existsSync(join(root, 'quipu.config.json'))) throw new Error('quipu.config.json already exists: this repository already uses Quipu');

  const detection = detect(root);
  const docs = layout(docsDir);
  const taken = [docs.architectureDir, docs.manualDir, docs.featuresFile].filter((p) => existsSync(join(root, p)));
  if (taken.length) throw new Error(`${taken.join(', ')} already exist${taken.length === 1 ? 's' : ''}: choose another folder for Quipu's documentation with --docs-dir (for example --docs-dir docs/quipu)`);

  const questions = questionsFor(detection, lang, [], acceptSuggestions);
  const entries = workspaceEntries(detection, questions);
  const adrDir = adrDirFor(detection, docs);
  const adrId = nextAdrNumber(root, adrDir);
  const adrPath = `${adrDir}/${adrId}-${slug(TEXT.en.adr.title(level))}.md`;
  const config = {
    adrDir, rulesDir: docsDir === '.' ? 'rules' : posix.join(docsDir, 'rules'), language: lang,
    adoption: { level, adr: adrId, baseline: BASELINE },
    workspaces: entries,
    checks: {},
    docs: { ...docs, manualLanguages: [lang] },
  };

  // Every file to create, decided before anything is written: a conflict aborts with nothing done.
  const files = new Map();
  files.set('quipu.config.json', { content: json(config), role: 'generated' });
  files.set(`${docs.architectureDir}/README.md`, { content: projectDocsReadme(lang, 'architecture', docs), role: 'scaffold' });
  files.set(`${docs.manualDir}/README.md`, { content: projectDocsReadme(lang, 'manual', docs), role: 'scaffold' });
  files.set(docs.featuresFile, { content: '[]\n', role: 'scaffold' });
  let archMap = mapHeader('architecture');
  for (const e of entries) {
    const doc = docPathFor(docs, e);
    files.set(doc, { content: architectureDoc(lang, e), role: 'scaffold' });
    archMap += mapEntry(doc, sourcesFor(root, e, detection.units));
  }
  files.set(docs.maps.architecture, { content: archMap, role: 'scaffold' });
  files.set(docs.maps.manual, { content: mapHeader('manual'), role: 'scaffold' });
  if (!existsSync(join(root, '.quipuignore'))) {
    files.set('.quipuignore', { content: '# Paths Quipu does not read, gitignore-like (dir/, *.ext, path/**). .gitignore is respected too.\n', role: 'scaffold' });
  }
  const skillDocs = '.agents/skills/docs-update/SKILL.md';
  if (!existsSync(join(root, skillDocs))) {
    files.set(skillDocs, { content: readFileSync(join(TEMPLATES, 'project/_agents/skills/docs-update/SKILL.md'), 'utf8').replaceAll('npx quipu-check', CHECK_CMD).replaceAll('npx quipu ', `node ${VENDOR}/cli/bin/quipu.mjs `), role: 'scaffold' });
  }
  const skillAdopt = '.agents/skills/quipu-adopt/SKILL.md';
  if (!existsSync(join(root, skillAdopt))) {
    files.set(skillAdopt, { content: readFileSync(join(TEMPLATES, 'adopt/_agents/skills/quipu-adopt/SKILL.md'), 'utf8'), role: 'scaffold' });
  }
  const workflow = '.github/workflows/quipu.yml';
  if (detection.github && !existsSync(join(root, workflow))) {
    files.set(workflow, { content: readFileSync(join(TEMPLATES, 'adopt/_github/workflows/quipu.yml'), 'utf8').replace('{{branch}}', defaultBranch(root)), role: 'scaffold' });
  }
  for (const path of files.keys()) {
    if (existsSync(join(root, path))) throw new Error(`${path} already exists; nothing was written`);
  }

  if (dryRun) {
    return { detection, questions, entries, files: [...files.keys()].sort(), dryRun: true };
  }

  for (const [path, f] of files) write(root, path, f.content);
  vendor(root);
  if (files.has(workflow) && resolve !== false) pinActions(root, resolve, { only: ['quipu.yml'] });
  const blocks = [addBlock(root, 'AGENTS.md', TEXT[lang].agents(CHECK_CMD))].filter(Boolean);
  const claude = readText(root, 'CLAUDE.md');
  if (claude === null || !claude.includes('@AGENTS.md')) {
    blocks.push(addBlock(root, 'CLAUDE.md', '@AGENTS.md'));
  }

  // The ADR, and the files it cites, must exist before the checks run, or their absence would
  // enter the baseline.
  write(root, adrPath, adrText(lang, adrId, level, 0));
  write(root, ANSWERS, json({ version: 1, questions }));
  write(root, BASELINE, json({ version: 1, findings: [] }));
  write(root, REPORT, '');
  const baselineList = writeBaseline(root, BASELINE, rawFindings(root));
  const count = baselineList.reduce((n, e) => n + (e.count ?? 1), 0);
  write(root, adrPath, adrText(lang, adrId, level, count));
  write(root, ANSWERS, json({ version: 1, questions }));
  write(root, REPORT, reportText(lang, detection, questions, entries, baselineList, level));

  const manifest = { version: 1, adoptedAt: new Date().toISOString(), lang, level, docsDir, files: [], dirs: [VENDOR], blocks: blocks.filter(Boolean) };
  for (const [path, f] of files) track(manifest, root, path, f.role);
  track(manifest, root, adrPath, 'scaffold');
  for (const p of [BASELINE, ANSWERS, REPORT]) track(manifest, root, p, 'generated');
  write(root, MANIFEST, json(manifest));
  return { detection, questions, entries, baseline: baselineList, count, files: [...manifest.files.map((f) => f.path), VENDOR, MANIFEST].sort(), blocks: manifest.blocks };
}

/**
 * `quipu adopt --update`: applies the answers in .quipu/answers.json, configures units that
 * appeared since, refreshes the vendored tooling and prunes fixed problems from the baseline.
 * It never adds to the baseline and never rewrites a configured unit's kind.
 */
export function update(root, { acceptSuggestions = false } = {}) {
  const manifest = loadManifest(root);
  if (!manifest) throw new Error('Quipu was not adopted here with "quipu adopt" (no .quipu/manifest.json)');
  const lang = manifest.lang ?? 'en';
  const config = JSON.parse(readText(root, 'quipu.config.json') ?? '{}');
  const docs = { ...layout(manifest.docsDir), ...(config.docs ?? {}) };
  const detection = detect(root);
  const previous = JSON.parse(readText(root, ANSWERS) ?? '{"questions":[]}').questions ?? [];
  const questions = questionsFor(detection, lang, previous, acceptSuggestions);
  const resolved = workspaceEntries(detection, questions);
  const current = config.workspaces ?? [];
  const added = [];
  for (const e of resolved) {
    const existing = current.find((c) => c.path === e.path);
    if (!existing) {
      current.push(e);
      added.push(e);
    } else if (existing.kind === 'service' && !existing.type && e.type) {
      existing.type = e.type;
    }
  }
  config.workspaces = current;
  write(root, 'quipu.config.json', json(config));
  track(manifest, root, 'quipu.config.json', 'generated');

  const created = [];
  for (const e of added) {
    const doc = docPathFor(docs, e);
    if (existsSync(join(root, doc))) continue;
    write(root, doc, architectureDoc(lang, e));
    track(manifest, root, doc, 'scaffold');
    created.push(doc);
    const map = docs.maps.architecture;
    const before = readText(root, map) ?? mapHeader('architecture');
    const tracked = manifest.files.find((f) => f.path === map);
    const untouched = tracked && tracked.sha256 === sha(before);
    write(root, map, `${before.replace(/\n*$/, '\n')}${mapEntry(doc, sourcesFor(root, e, detection.units))}`);
    if (untouched) track(manifest, root, map, 'scaffold');
  }

  vendor(root);
  if (added.length) adoptDebtOf(root, added, config.adoption?.adr);
  const pruned = prune(root);
  write(root, ANSWERS, json({ version: 1, questions }));
  write(root, REPORT, reportText(lang, detection, questions, current, pruned.list, config.adoption?.level ?? manifest.level));
  for (const p of [BASELINE, ANSWERS, REPORT]) track(manifest, root, p, 'generated');
  write(root, MANIFEST, json(manifest));
  return { added, created, removed: pruned.removed, open: questions.filter((q) => !q.answer).length };
}

/**
 * A unit configured after the adoption (once its question is answered) brings the problems it
 * already had. They are debt of the adoption, not regressions, so they enter the baseline citing
 * the adoption ADR, which is what lets the baseline check accept the growth.
 */
function adoptDebtOf(root, units, adr) {
  const config = JSON.parse(readText(root, 'quipu.config.json') ?? '{}');
  const path = config.adoption?.baseline ?? BASELINE;
  const baseline = readBaseline(root, path) ?? { version: 1, findings: [] };
  const belongs = (f) => units.some((u) => f.file === u.path || f.file.startsWith(`${u.path}/`)
    || (f.file === 'quipu.config.json' && f.message.startsWith(`${u.path}: `)));
  const counts = new Map(baseline.findings.map((e) => [key(e), e]));
  for (const f of rawFindings(root)) {
    if (f.level !== 'error' || !belongs(f)) continue;
    const entry = counts.get(key(f));
    if (entry) {
      entry.count = (entry.count ?? 1) + 1;
      if (adr) entry.adr = adr;
    } else {
      counts.set(key(f), { check: f.check, file: f.file, message: f.message, count: 1, ...(adr && { adr }) });
    }
  }
  write(root, path, json({ version: 1, findings: [...counts.values()].sort((a, b) => key(a).localeCompare(key(b))) }));
}

/**
 * `quipu baseline prune`: removes from the baseline what no longer happens. Counts only go down,
 * so this can never hide a new problem.
 */
export function prune(root) {
  const config = JSON.parse(readText(root, 'quipu.config.json') ?? '{}');
  const path = config.adoption?.baseline ?? BASELINE;
  const baseline = readBaseline(root, path);
  if (!baseline) throw new Error(`no baseline at ${path}`);
  const now = new Map();
  for (const f of rawFindings(root)) if (f.level === 'error') now.set(key(f), (now.get(key(f)) ?? 0) + 1);
  let removed = 0;
  const list = [];
  for (const e of baseline.findings) {
    const keep = Math.min(e.count ?? 1, now.get(key(e)) ?? 0);
    removed += (e.count ?? 1) - keep;
    if (keep > 0) list.push({ ...e, count: keep });
  }
  write(root, path, json({ version: 1, findings: list }));
  return { list, removed };
}

/**
 * `quipu adopt --undo`: removes what the adoption added. Generated files go; scaffold files the
 * team edited since (an architecture document, for example) stay unless `force`, and are listed.
 */
export function undo(root, { force = false } = {}) {
  const manifest = loadManifest(root);
  if (!manifest) throw new Error('nothing to undo: no .quipu/manifest.json');
  const removed = [];
  const kept = [];
  for (const f of manifest.files) {
    const text = readText(root, f.path);
    if (text === null) continue;
    if (f.role === 'scaffold' && sha(text) !== f.sha256 && !force) {
      kept.push(f.path);
      continue;
    }
    rmSync(join(root, f.path));
    removed.push(f.path);
  }
  // A block is removed with its markers; a file that held only the block goes with it.
  for (const b of manifest.blocks ?? []) removeBlock(root, b.file);
  for (const d of manifest.dirs ?? []) rmSync(join(root, d), { recursive: true, force: true });
  rmSync(join(root, MANIFEST), { force: true });
  // Remove the folders the adoption left empty.
  const dirs = new Set();
  for (const f of [...manifest.files.map((x) => x.path), MANIFEST, ...(manifest.dirs ?? [])]) {
    for (let d = posix.dirname(f); d !== '.'; d = posix.dirname(d)) dirs.add(d);
  }
  for (const d of [...dirs].sort((a, b) => b.length - a.length)) {
    const full = join(root, d);
    try {
      if (existsSync(full) && !readdirSync(full).length) rmdirSync(full);
    } catch {
      // not empty or not ours
    }
  }
  return { removed, kept };
}
