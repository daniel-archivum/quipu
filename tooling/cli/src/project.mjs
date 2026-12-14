import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/** The nearest folder, going up from `start`, with quipu.config.json or a package.json declaring workspaces. */
export function findRoot(start = process.cwd()) {
  let dir = resolve(start);
  for (;;) {
    if (existsSync(join(dir, 'quipu.config.json'))) return dir;
    const pkg = join(dir, 'package.json');
    if (existsSync(pkg)) {
      try {
        if (JSON.parse(readFileSync(pkg, 'utf8')).workspaces) return dir;
      } catch {
        // keep looking
      }
    }
    const parent = dirname(dir);
    if (parent === dir) return resolve(start);
    dir = parent;
  }
}

export function loadConfig(root) {
  const path = join(root, 'quipu.config.json');
  const user = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  return { adrDir: 'architecture/decisions', rulesDir: 'rules', language: 'en', ...user };
}

export const LANGUAGES = ['en', 'pt-BR', 'es'];

export function slug(text) {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

export const NAME = /^[a-z][a-z0-9-]{1,38}[a-z0-9]$/;
