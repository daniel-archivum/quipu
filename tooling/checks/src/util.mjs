import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export const IGNORED_DIRS = new Set([
  'node_modules', '.git', '.turbo', 'dist', 'build', 'coverage', '.venv', 'venv',
  '__pycache__', '.terraform', '.next', '.pytest_cache', '.ruff_cache', '.mypy_cache',
  // Quipu's own folder in adopted repositories: baseline, reports and the copy of the tooling.
  '.quipu',
]);

/** Walks `dir` recursively and returns file paths, skipping generated and vendored folders. */
export function walk(dir, { ignore = IGNORED_DIRS } = {}) {
  const out = [];
  if (!existsSync(dir)) return out;
  const stack = [dir];
  while (stack.length) {
    const current = stack.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!ignore.has(entry.name)) stack.push(join(current, entry.name));
      } else if (entry.isFile()) {
        out.push(join(current, entry.name));
      }
    }
  }
  return out.sort();
}

export function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function rel(root, path) {
  return relative(root, path).split(sep).join('/');
}

export function isFile(path) {
  try {
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

/** A finding: one rule broken at one place. `level` is `error` or `warn`. */
export function finding(check, file, message, { line, level = 'error' } = {}) {
  return { check, file, line, message, level };
}
