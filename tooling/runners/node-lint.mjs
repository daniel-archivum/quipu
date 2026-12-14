#!/usr/bin/env node
// Syntax-only lint for Quipu's own dependency-free tooling: `node --check` on every module.
// It catches broken files, not style. A real linter can replace it without changing the task.
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const SKIP = new Set(['node_modules', 'templates', 'fixtures', '.turbo']);
function files(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return SKIP.has(e.name) ? [] : files(join(dir, e.name));
    return /\.(mjs|cjs|js)$/.test(e.name) ? [join(dir, e.name)] : [];
  });
}

const list = files(process.argv[2] ?? '.');
let failed = 0;
for (const f of list) {
  try {
    execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
  } catch (err) {
    failed++;
    process.stderr.write(err.stderr?.toString() ?? String(err));
  }
}
console.log(`node-lint: ${list.length} file(s), ${failed} with syntax errors`);
process.exit(failed ? 1 : 0);
