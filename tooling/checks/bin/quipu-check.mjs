#!/usr/bin/env node
import { CHECKS, runCheck } from '../src/index.mjs';

const USAGE = `Usage: quipu-check <check|all> [--root <dir>] [--path <dir>]

Checks:
  task-contract   every workspace implements lint/test/security (+ typecheck, build) and has tests
  boundaries      no service depends on or imports another service; no dependency cycles
  compose-ports   compose files publish ports on 127.0.0.1 only
  public-env      variables exposed to the browser are allowlisted in public-env.json
  secrets         no credential in files git would commit (--path limits the folder)
  dist-secrets    no credential in apps' build output (run after build; --path for one folder)
  actions-pinned  third-party GitHub Actions pinned to a full commit hash
  all             every check above except dist-secrets`;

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
let results;
try {
  results = names.flatMap((n) => runCheck(n, root, { path: opt('--path') }));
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
