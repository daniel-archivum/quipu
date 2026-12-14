import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readJson, rel } from './util.mjs';

/**
 * Lists the workspaces declared in the root package.json. Supports the patterns Quipu uses:
 * a literal path (`infra`) or one trailing `/*` (`services/*`).
 */
export function listWorkspaces(root) {
  const pkg = readJson(join(root, 'package.json'));
  const patterns = Array.isArray(pkg.workspaces) ? pkg.workspaces : pkg.workspaces?.packages ?? [];
  const dirs = [];
  for (const pattern of patterns) {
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
  return dirs.sort().map((dir) => {
    const manifest = readJson(join(dir, 'package.json'));
    return { dir, path: rel(root, dir), name: manifest.name, manifest, kind: manifest.quipu?.kind };
  });
}
