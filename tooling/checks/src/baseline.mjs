import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { adrExists } from './config.mjs';
import { finding } from './util.mjs';

/**
 * The baseline of a repository that adopted Quipu: the problems that already existed on the day
 * of adoption. A finding in the baseline is reported as a warning; a new one blocks. Without it, a
 * real repository fails hundreds of checks on day one and the adoption stops there.
 *
 * The baseline only shrinks. A problem that is fixed leaves it (`quipu baseline prune`), and an
 * entry added after the adoption needs an existing ADR in its `adr` field, checked against the
 * base branch by `quipu-check baseline --base <ref>`.
 *
 * An entry is `{ check, file, message, count }`: the line is left out on purpose, so that editing
 * a file above an old problem does not make it look new. `count` covers the same problem repeated
 * in one file. Messages never carry the value of a secret, only the rule that matched.
 */

/** Checks whose findings can be baselined: docs-drift and manual-coverage already judge only the change. */
export const BASELINED = new Set(['task-contract', 'boundaries', 'compose-ports', 'public-env', 'secrets', 'dist-secrets', 'actions-pinned', 'docs-map', 'doc-refs', 'manual-style']);

export const key = (f) => `${f.check}\u0000${f.file}\u0000${f.message}`;

export function parseBaseline(text, file = 'baseline') {
  const data = JSON.parse(text);
  if (!data || !Array.isArray(data.findings)) throw new Error(`${file}: expected { "version": 1, "findings": [...] }`);
  return data;
}

export function readBaseline(root, path) {
  const full = join(root, path);
  if (!existsSync(full)) return null;
  return parseBaseline(readFileSync(full, 'utf8'), path);
}

export function writeBaseline(root, path, findings, { previous } = {}) {
  const counts = new Map();
  for (const f of findings) {
    if (f.level !== 'error' || !BASELINED.has(f.check)) continue;
    const k = key(f);
    const entry = counts.get(k) ?? { check: f.check, file: f.file, message: f.message, count: 0 };
    entry.count++;
    counts.set(k, entry);
  }
  // Keep the ADR an entry was added under.
  for (const old of previous?.findings ?? []) {
    const entry = counts.get(key(old));
    if (entry && old.adr) entry.adr = old.adr;
  }
  const list = [...counts.values()].sort((a, b) => key(a).localeCompare(key(b)));
  const full = join(root, path);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, `${JSON.stringify({ version: 1, findings: list }, null, 2)}\n`);
  return list;
}

/**
 * Marks the findings of one check that are in the baseline as warnings, and reports baseline
 * entries of that check that no longer happen (fixed: prune them). `complete` is false when the
 * check ran over part of the repository, where a missing finding proves nothing.
 */
export function applyBaseline(name, found, baseline, baselinePath, { complete = true } = {}) {
  if (!baseline || !BASELINED.has(name)) return found;
  const budget = new Map();
  for (const e of baseline.findings) if (e.check === name) budget.set(key(e), { entry: e, left: e.count ?? 1 });
  const out = found.map((f) => {
    const b = budget.get(key(f));
    if (f.level !== 'error' || !b || b.left <= 0) return f;
    b.left--;
    return { ...f, level: 'warn', message: `${f.message} (baseline)`, baseline: true };
  });
  if (complete) {
    for (const { entry, left } of budget.values()) {
      if (left > 0) {
        out.push(finding(name, baselinePath,
          `fixed since the baseline (${entry.file}: ${entry.message}); run "quipu baseline prune" so it cannot come back unnoticed`,
          { level: 'warn' }));
      }
    }
  }
  return out;
}

function baseVersion(root, base, path) {
  try {
    return execFileSync('git', ['show', `${base}:${path}`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return null;
  }
}

/**
 * `quipu-check baseline`: the file is valid, it never grows without an ADR, and at level 3 it is
 * empty. Growth is measured against `base` when given (pull requests); an entry that is new or
 * counts more than on the base branch needs `"adr"` pointing to an existing ADR.
 */
export function checkBaseline(root, config, adoption, { base } = {}) {
  if (!adoption) return [];
  const path = adoption.baseline;
  let baseline;
  try {
    baseline = readBaseline(root, path);
  } catch (err) {
    return [finding('baseline', path, err.message)];
  }
  const out = [];
  if (!baseline) {
    if (adoption.level >= 1) out.push(finding('baseline', path, 'no baseline file; run "quipu adopt" or create an empty one'));
    return out;
  }
  for (const e of baseline.findings) {
    if (!e.check || !e.file || !e.message) out.push(finding('baseline', path, 'every entry needs "check", "file" and "message"'));
    else if (!BASELINED.has(e.check)) out.push(finding('baseline', path, `"${e.check}" cannot be baselined`));
    if (e.adr && !adrExists(root, config, e.adr)) out.push(finding('baseline', path, `entry cites ADR-${e.adr}, which does not exist (${e.file}: ${e.message})`));
  }
  if (adoption.level === 3 && baseline.findings.length) {
    out.push(finding('baseline', path, `level 3 requires an empty baseline; ${baseline.findings.length} entr${baseline.findings.length === 1 ? 'y' : 'ies'} left`));
  }
  // No baseline on the base branch: this change is the adoption itself, nothing to compare.
  const text = base ? baseVersion(root, base, path) : null;
  if (text) {
    let before = new Map();
    try {
      before = new Map(parseBaseline(text).findings.map((e) => [key(e), e.count ?? 1]));
    } catch {
      // an invalid base version cannot be compared; treat every entry as new
    }
    for (const e of baseline.findings) {
      const grew = (e.count ?? 1) > (before.get(key(e)) ?? 0);
      if (grew && !(e.adr && adrExists(root, config, e.adr))) {
        out.push(finding('baseline', path,
          `baseline grew without an ADR (${e.file}: ${e.message}); fix the problem, or record why it stays in an ADR and cite it in "adr"`));
      }
    }
  }
  return out;
}
