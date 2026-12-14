import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { finding, rel, walk } from './util.mjs';

/**
 * A docs map says which code each document describes:
 *
 *   version: 1
 *   sections:
 *     - doc: architecture/services/billing.md
 *       sources: [services/billing/**, packages/contracts/billing/**]
 *
 * The same format serves the architecture and the user manual. The parser accepts only this
 * shape, on purpose: a map nobody can read at a glance stops being maintained.
 */
export function parseMap(text, file = 'map') {
  const sections = [];
  let current = null;
  text.split('\n').forEach((raw, i) => {
    const line = raw.replace(/\s+#.*$/, '');
    if (!line.trim() || line.trim().startsWith('#')) return;
    let m;
    if ((m = line.match(/^\s*-\s*doc:\s*(\S+)\s*$/))) {
      current = { doc: m[1], sources: [], line: i + 1 };
      sections.push(current);
    } else if ((m = line.match(/^\s+sources:\s*\[(.*)\]\s*$/))) {
      if (!current) throw new Error(`${file}:${i + 1}: "sources" before any "doc"`);
      current.sources = m[1].split(',').map((s) => s.trim().replace(/^['"]|['"]$/g, '')).filter(Boolean);
    } else if (!/^(version|sections):/.test(line)) {
      throw new Error(`${file}:${i + 1}: unexpected line; only "- doc:" and "sources: [..]" are allowed`);
    }
  });
  return sections;
}

/** `**` crosses folders, `*` and `?` do not. */
export function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      re += glob[i + 2] === '/' ? '(?:.*/)?' : '.*';
      i += glob[i + 2] === '/' ? 2 : 1;
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}

export function loadMap(root, mapPath) {
  const full = join(root, mapPath);
  if (!existsSync(full)) return null;
  return parseMap(readFileSync(full, 'utf8'), mapPath).map((s) => ({ ...s, patterns: s.sources.map(globToRegExp) }));
}

export function repoFiles(root) {
  try {
    return execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' })
      .split('\n').filter(Boolean);
  } catch {
    return walk(root).map((f) => rel(root, f));
  }
}

/**
 * Map integrity: every document exists, every glob still matches a file (a glob that matches
 * nothing means the code moved and the document no longer watches it), and every section
 * watches something.
 */
export function checkMapIntegrity(root, mapPath, sections, files = repoFiles(root)) {
  const out = [];
  for (const s of sections) {
    if (!existsSync(join(root, s.doc))) {
      out.push(finding('docs-map', mapPath, `"${s.doc}" does not exist`, { line: s.line }));
    }
    if (!s.sources.length) {
      out.push(finding('docs-map', mapPath, `"${s.doc}" watches no code yet; list the code it describes in "sources"`, { line: s.line, level: 'warn' }));
    }
    s.patterns.forEach((re, k) => {
      if (!files.some((f) => re.test(f))) {
        out.push(finding('docs-map', mapPath, `"${s.sources[k]}" (for ${s.doc}) matches no file; the code moved or was removed`, { line: s.line }));
      }
    });
  }
  return out;
}

/** Every service and app is described by at least one architecture document. */
export function checkWorkspaceCoverage(mapPath, sections, workspaces) {
  const out = [];
  // The root as a workspace (a single project, or an app at the root of a monorepo) is described
  // by any source that is not inside another workspace.
  const others = workspaces.filter((w) => w.path !== '.').map((w) => `${w.path}/`);
  const covers = (ws, s) => (ws.path === '.'
    ? s.sources.some((src) => !others.some((o) => src.startsWith(o)))
    : s.patterns.some((re) => re.test(`${ws.path}/package.json`)));
  for (const ws of workspaces.filter((w) => w.kind === 'service' || w.kind === 'app')) {
    if (!sections.some((s) => covers(ws, s))) {
      out.push(finding('docs-map', mapPath, `${ws.kind} "${ws.path}" is not described by any document in the map`));
    }
  }
  return out;
}

export function changedFiles(root, base) {
  if (!/^[\w./-]+$/.test(base)) throw new Error(`invalid base "${base}"`);
  return execFileSync('git', ['diff', '--name-only', `${base}...HEAD`], { cwd: root, encoding: 'utf8' })
    .split('\n').filter(Boolean);
}

/**
 * Justifications written in the pull request description, one per line:
 *   docs-unchanged: architecture/services/billing.md — only a log message changed
 * The reason is what lets a reviewer tell "decided not to update" from "did not see".
 */
export function parseJustifications(body = '') {
  const out = new Map();
  for (const m of body.matchAll(/^\s*[-*]?\s*docs-unchanged:\s*(\S+)\s+(?:—|–|-{1,2})\s+(.+?)\s*$/gim)) {
    if (m[2].length >= 10) out.set(m[1], m[2]);
  }
  return out;
}

/**
 * Docs drift: a change touched code that a document describes, and the document was not
 * touched in the same change. Each such document must be updated or justified in the PR
 * description. Returns findings plus a summary for the PR comment.
 */
export function checkDocsDrift(mapPath, sections, changed, justifications = new Map(), label = 'docs') {
  const changedSet = new Set(changed);
  const pending = [];
  const justified = [];
  for (const s of sections) {
    if (changedSet.has(s.doc)) continue;
    const triggers = changed.filter((f) => s.patterns.some((re) => re.test(f)));
    if (!triggers.length) continue;
    const reason = justifications.get(s.doc);
    (reason ? justified : pending).push({ doc: s.doc, triggers, reason });
  }
  const findings = pending.map((p) => finding(`${label}-drift`, p.doc,
    `code it describes changed (${p.triggers.slice(0, 3).join(', ')}${p.triggers.length > 3 ? ', …' : ''}); update it or add "docs-unchanged: ${p.doc} — <reason>" to the PR description`));
  return { findings, pending, justified };
}

export function driftMarkdown(label, { pending, justified }, mapPath) {
  const marker = `<!-- quipu:${label}-drift -->`;
  const lines = [marker, `### ${label === 'manual' ? 'User manual' : 'Architecture'}: documents and the code they describe`, ''];
  if (!pending.length && !justified.length) {
    lines.push('No document describes the code this change touched, or every one was updated. ✅');
    return lines.join('\n');
  }
  if (pending.length) {
    lines.push('**Needs a decision** (blocks the merge): update the document, or add a line to the PR description:', '');
    lines.push('```', ...pending.map((p) => `docs-unchanged: ${p.doc} — <why this change does not affect it>`), '```', '');
    for (const p of pending) lines.push(`- \`${p.doc}\` ← ${p.triggers.map((t) => `\`${t}\``).join(', ')}`);
    lines.push('');
  }
  if (justified.length) {
    lines.push('**Left unchanged on purpose:**', '');
    for (const j of justified) lines.push(`- \`${j.doc}\`: ${j.reason}`);
    lines.push('');
  }
  lines.push(`Map: \`${mapPath}\`. Open each document before deciding: the map matches by path, not by meaning.`);
  return lines.join('\n');
}
