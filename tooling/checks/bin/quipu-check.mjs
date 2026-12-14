#!/usr/bin/env node
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHECKS, runCheck } from '../src/index.mjs';

const USAGE = `Usage: quipu-check <check|all> [--root <dir>] [--path <dir>] [--base <ref>]
       quipu-check docs-drift [--base origin/main] [--event <github event file>] [--map architecture|manual] [--markdown <dir>]

Checks:
  task-contract   every workspace implements lint/test/security (+ typecheck, build) and has tests
  boundaries      no service depends on or imports another service; no dependency cycles
  compose-ports   compose files publish ports on 127.0.0.1 only
  public-env      variables exposed to the browser are allowlisted in public-env.json
  secrets         no credential in files git would commit (--path limits the folder)
  dist-secrets    no credential in apps' build output (run after build; --path for one folder)
  actions-pinned  third-party GitHub Actions pinned to a full commit hash
  docs-map        docs maps point to existing documents and files; every service and app is described
  doc-refs        code references in the architecture (path, path:line, path::symbol) resolve
  manual-style    user manual sections have the required shape and no code jargon
  manual-coverage every user-facing feature has a manual section (new ones block; --base to compare)
  docs-drift      code changed without its documents: update them or justify in the PR description
  baseline        adopted repositories: the baseline is valid and never grows without an ADR (--base)
  all             every check above except dist-secrets, manual-coverage and docs-drift`;

const args = process.argv.slice(2);
const name = args[0];
const opt = (flag) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : undefined;
};

if (!name || name === '--help' || name === '-h') {
  console.log(USAGE);
  process.exit(name ? 0 : 2);
}

const root = opt('--root') ?? process.cwd();
const names = name === 'all' ? CHECKS : [name];
const base = opt('--base');
let results;
try {
  results = names.flatMap((n) => {
    const options = { path: opt('--path'), base, event: opt('--event'), map: opt('--map') };
    const found = runCheck(n, root, options);
    const dir = opt('--markdown');
    if (dir && options.summaries) {
      mkdirSync(dir, { recursive: true });
      for (const s of options.summaries) writeFileSync(join(dir, `${s.label}-drift.md`), `${s.markdown}\n`);
    }
    return found;
  });
} catch (err) {
  console.error(err.message);
  console.error(USAGE);
  process.exit(2);
}

for (const r of results) {
  const where = r.line ? `${r.file}:${r.line}` : r.file;
  console.log(`${r.level.padEnd(5)} ${r.check.padEnd(14)} ${where}  ${r.message}`);
}
const errors = results.filter((r) => r.level === 'error').length;
const warnings = results.length - errors;
console.log(`quipu-check ${names.join(', ')}: ${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);
