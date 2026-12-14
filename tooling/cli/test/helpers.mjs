import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function project(config) {
  const root = mkdtempSync(join(tmpdir(), 'quipu-cli-'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({
    name: 'demo', private: true, workspaces: ['apps/*', 'services/*', 'packages/*'],
  }));
  if (config) writeFileSync(join(root, 'quipu.config.json'), JSON.stringify(config));
  return root;
}
