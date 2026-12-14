import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { finding, rel, walk } from './util.mjs';

/** Headings each manual section must have, per language. */
export const MANUAL_SHAPE = {
  en: { what: '## What it is', scenario: '## Scenario:', pre: '**Preconditions**', steps: '**Steps**', result: '**Expected result**', trouble: '## Troubleshooting', word: 'scenario' },
  'pt-BR': { what: '## O que é', scenario: '## Cenário:', pre: '**Pré-condições**', steps: '**Passo a passo**', result: '**Resultado esperado**', trouble: '## Solução de problemas', word: 'cenário' },
  es: { what: '## Qué es', scenario: '## Escenario:', pre: '**Precondiciones**', steps: '**Pasos**', result: '**Resultado esperado**', trouble: '## Solución de problemas', word: 'escenario' },
};

/** Words that belong to the code, not to the person using the product. */
export const JARGON = {
  en: ['endpoint', 'api', 'payload', 'json', 'sql', 'database', 'backend', 'frontend', 'null', 'undefined', 'webhook', 'query', 'stack trace', 'http', 'status code', 'migration', 'schema'],
  'pt-BR': ['endpoint', 'api', 'payload', 'json', 'sql', 'banco de dados', 'backend', 'frontend', 'null', 'undefined', 'webhook', 'query', 'stack trace', 'http', 'status code', 'migration', 'schema'],
  es: ['endpoint', 'api', 'payload', 'json', 'sql', 'base de datos', 'backend', 'frontend', 'null', 'undefined', 'webhook', 'query', 'stack trace', 'http', 'status code', 'migración', 'schema'],
};

export function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) return null;
  return Object.fromEntries(m[1].split('\n').map((l) => l.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map((x) => [x[1], x[2].trim().replace(/^['"]|['"]$/g, '')]));
}

/**
 * The manual is written for the person who uses the product, not for engineers:
 * every section has the same shape (what it is, scenarios with preconditions, steps and
 * expected result, troubleshooting), no code jargon and no code, and a scenario's
 * preconditions never send the reader to another scenario (an assistant answering from one
 * section cannot follow the reference).
 */
export function checkManualStyle(root, manualDir, languages, allowed = []) {
  const out = [];
  const allow = new Set(allowed.map((t) => t.toLowerCase()));
  for (const lang of languages) {
    const shape = MANUAL_SHAPE[lang];
    if (!shape) {
      out.push(finding('manual-style', 'quipu.config.json', `no manual shape for language "${lang}" (${Object.keys(MANUAL_SHAPE).join(', ')})`));
      continue;
    }
    const terms = JARGON[lang].filter((t) => !allow.has(t));
    const jargon = new RegExp(`(?<![\\w-])(${terms.map((t) => t.replace(/ /g, '\\s+')).join('|')})(?![\\w-])`, 'i');
    for (const file of walk(join(root, manualDir, lang)).filter((f) => f.endsWith('.md') && !f.endsWith('README.md'))) {
      const where = rel(root, file);
      const text = readFileSync(file, 'utf8');
      const meta = frontmatter(text);
      if (!meta?.feature || !meta?.title) {
        out.push(finding('manual-style', where, 'needs front matter with "feature" and "title"'));
      }
      for (const key of ['what', 'scenario', 'trouble']) {
        if (!text.includes(shape[key])) out.push(finding('manual-style', where, `missing "${shape[key]}"`));
      }
      const scenarios = text.split(shape.scenario).slice(1).map((s) => s.split(/\n## /)[0]);
      scenarios.forEach((body, k) => {
        for (const key of ['pre', 'steps', 'result']) {
          if (!body.includes(shape[key])) out.push(finding('manual-style', where, `scenario ${k + 1} is missing "${shape[key]}"`));
        }
        const pre = body.split(shape.pre)[1]?.split(/\n\*\*/)[0] ?? '';
        if (new RegExp(`\\b${shape.word}\\b`, 'i').test(pre)) {
          out.push(finding('manual-style', where, `scenario ${k + 1}: preconditions refer to another ${shape.word}; state them in full`));
        }
      });
      let inFence = false;
      text.replace(/^---\n[\s\S]*?\n---\n/, (m) => '\n'.repeat(m.split('\n').length - 1)).split('\n').forEach((line, i) => {
        if (line.trim().startsWith('```')) {
          inFence = !inFence;
          out.push(finding('manual-style', where, 'code blocks do not belong in the user manual', { line: i + 1 }));
          return;
        }
        if (inFence || line.startsWith('#')) return;
        if (/`[^`]+`/.test(line)) out.push(finding('manual-style', where, 'inline code does not belong in the user manual; name what the user sees on screen', { line: i + 1 }));
        const word = line.replace(/https?:\/\/\S+/g, '').match(jargon);
        if (word) out.push(finding('manual-style', where, `"${word[1]}" is code jargon; use the words the user sees on screen`, { line: i + 1 }));
      });
    }
  }
  return out;
}

function readFeatures(text) {
  const list = JSON.parse(text);
  if (!Array.isArray(list)) throw new Error('must be an array');
  return list;
}

/**
 * Every feature the user sees (`audience: "user"` in the features file) has a manual section
 * in every manual language. Only what the change adds blocks: a feature that already lacked a
 * section before (present at `base`) is reported as a warning, so adopting the rule does not
 * freeze the repository.
 */
export function checkManualCoverage(root, { featuresFile, manualDir, languages, base }) {
  const out = [];
  const path = join(root, featuresFile);
  if (!existsSync(path)) return out;
  let features;
  try {
    features = readFeatures(readFileSync(path, 'utf8'));
  } catch (err) {
    return [finding('manual-coverage', featuresFile, `invalid: ${err.message}`)];
  }
  let before = new Set();
  if (base) {
    try {
      const old = execFileSync('git', ['show', `${base}:${featuresFile}`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      before = new Set(readFeatures(old).map((f) => f.id));
    } catch {
      // the file is new in this change: every feature in it is new
    }
  }
  const sections = new Map();
  for (const lang of languages) {
    const ids = new Set();
    for (const file of walk(join(root, manualDir, lang)).filter((f) => f.endsWith('.md'))) {
      const meta = frontmatter(readFileSync(file, 'utf8'));
      if (meta?.feature) ids.add(meta.feature);
    }
    sections.set(lang, ids);
  }
  for (const f of features) {
    if (!f?.id || !f?.name || !['user', 'internal'].includes(f?.audience)) {
      out.push(finding('manual-coverage', featuresFile, `every feature needs "id", "name" and "audience" ("user" or "internal"): ${JSON.stringify(f)}`));
      continue;
    }
    if (f.audience !== 'user') continue;
    for (const lang of languages) {
      if (sections.get(lang).has(f.id)) continue;
      const existing = before.has(f.id);
      out.push(finding('manual-coverage', featuresFile,
        `feature "${f.id}" has no section in ${manualDir}/${lang}/${existing ? ' (it already lacked one before this change)' : ''}`,
        { level: existing ? 'warn' : 'error' }));
    }
  }
  return out;
}
