import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readJson, rel } from './util.mjs';
import { loadConfig } from './config.mjs';

function npmPatterns(root) {
  const path = join(root, 'package.json');
  if (!existsSync(path)) return [];
  const pkg = readJson(path);
  return Array.isArray(pkg.workspaces) ? pkg.workspaces : pkg.workspaces?.packages ?? [];
}

/**
 * Lists the workspaces of the repository, from two sources:
 *
 * 1. the npm workspaces of the root package.json, as a Quipu project is born. Supports a literal
 *    path (`infra`) or one trailing `/*` (`services/*`);
 * 2. the `workspaces` of quipu.config.json, which is how an existing repository adopts Quipu
 *    without moving code: `{ "path": "api", "kind": "service", "type": "api",
 *    "tasks": { "lint": "ruff check .", "test": "pytest" } }`. An entry with the path of an npm
 *    workspace adds or overrides its kind, type and tasks.
 *
 * `tasks` holds shell commands run from the workspace folder; a package.json script with the same
 * task name counts too. `source` is the file that declares the workspace, where findings point.
 */
export function listWorkspaces(root) {
  const dirs = [];
  for (const pattern of npmPatterns(root)) {
    if (pattern.endsWith('/*')) {
      const base = join(root, pattern.slice(0, -2));
      if (!existsSync(base)) continue;
      for (const entry of readdirSync(base, { withFileTypes: true })) {
        if (entry.isDirectory() && existsSync(join(base, entry.name, 'package.json'))) {
          dirs.push(join(base, entry.name));
        }
      }
    } else if (existsSync(join(root, pattern, 'package.json'))) {
      dirs.push(join(root, pattern));
    }
  }
  const byPath = new Map();
  for (const dir of dirs.sort()) {
    const manifest = readJson(join(dir, 'package.json'));
    const path = rel(root, dir);
    byPath.set(path, {
      dir, path, name: manifest.name, manifest, kind: manifest.quipu?.kind,
      tasks: {}, source: `${path}/package.json`,
    });
  }
  for (const entry of loadConfig(root).workspaces ?? []) {
    if (!entry?.path) continue;
    const path = entry.path.replace(/\/+$/, '') || '.';
    const dir = path === '.' ? root : join(root, path);
    const existing = byPath.get(path);
    const pkg = join(dir, 'package.json');
    const manifest = existing?.manifest ?? (existsSync(pkg) ? readJson(pkg) : { name: path });
    const tasks = entry.tasks ?? {};
    const quipu = { ...manifest.quipu, ...(entry.kind && { kind: entry.kind }), ...(entry.type && { type: entry.type }) };
    if (entry.protected !== undefined) quipu.protected = entry.protected;
    byPath.set(path, {
      dir, path, name: manifest.name ?? path,
      manifest: { ...manifest, quipu, scripts: { ...manifest.scripts, ...tasks } },
      kind: quipu.kind, tasks, source: 'quipu.config.json', declared: true,
    });
  }
  return [...byPath.values()].sort((a, b) => a.path.localeCompare(b.path));
}
