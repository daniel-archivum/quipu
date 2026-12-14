import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { finding } from './util.mjs';

const USES = /^\s*-?\s*uses:\s*['"]?([^\s'"#]+)/;

/**
 * Third-party GitHub Actions are pinned by full commit hash (principles §6.6). A tag can be
 * moved to point at malicious code; a commit hash cannot. Local actions (`./…`) and
 * `docker://` images are not checked here.
 */
export function checkActionsPinned(root, level = 'error') {
  const dir = join(root, '.github', 'workflows');
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).sort()) {
    const lines = readFileSync(join(dir, name), 'utf8').split('\n');
    lines.forEach((line, i) => {
      const m = line.match(USES);
      if (!m) return;
      const ref = m[1];
      if (ref.startsWith('./') || ref.startsWith('docker://')) return;
      if (!/@[0-9a-f]{40}$/.test(ref)) {
        out.push(finding('actions-pinned', `.github/workflows/${name}`,
          `"${ref}" is not pinned to a full commit hash`, { line: i + 1, level }));
      }
    });
  }
  return out;
}
