import { spawnSync } from 'node:child_process';
import { listWorkspaces } from '../../checks/src/workspaces.mjs';

/**
 * `quipu test-protected`: runs the tests of every workspace marked `"quipu": { "protected": true }`
 * (security boundaries, authorization, frozen contracts), without cache and regardless of what
 * the change touched. These are the tests that must never be skipped by `--affected`.
 */
export function protectedWorkspaces(root) {
  return listWorkspaces(root).filter((w) => w.manifest.quipu?.protected === true);
}

export function testProtected(root, run = (args) => spawnSync('npm', args, { cwd: root, stdio: 'inherit' }).status) {
  const list = protectedWorkspaces(root);
  if (!list.length) {
    console.log('no protected workspace; mark one with "quipu": { "protected": true }');
    return 0;
  }
  let failed = 0;
  for (const ws of list) {
    console.log(`protected: ${ws.name}`);
    if (run(['run', 'test', '--workspace', ws.path]) !== 0) failed++;
  }
  return failed ? 1 : 0;
}
