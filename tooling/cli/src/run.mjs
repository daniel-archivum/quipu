import { spawnSync } from 'node:child_process';
import { changedFiles } from '../../checks/src/docs-map.mjs';
import { listWorkspaces } from '../../checks/src/workspaces.mjs';

/**
 * `quipu run <task> [--base <ref>]`: runs a task of the task contract in every workspace, the
 * same way whether the workspace is an npm workspace or one declared in quipu.config.json. A
 * declared command runs in the workspace folder; otherwise the package.json script runs. With
 * `--base`, only workspaces with files changed since that ref run (the role of Turborepo's
 * `--affected` in repositories that are not npm monorepos).
 */
export function affected(workspaces, changed) {
  return workspaces.filter((ws) => ws.path === '.' ? changed.length > 0 : changed.some((f) => f === ws.path || f.startsWith(`${ws.path}/`)));
}

export function runTask(root, task, { base, exec = defaultExec, log = console.log } = {}) {
  let list = listWorkspaces(root);
  if (base) list = affected(list, changedFiles(root, base));
  let failed = 0;
  let ran = 0;
  for (const ws of list) {
    const declared = ws.tasks?.[task];
    const script = !declared && ws.manifest.scripts?.[task];
    if (!declared && !script) continue;
    ran++;
    log(`quipu run ${task}: ${ws.path}`);
    const status = declared ? exec(declared, ws.dir, true) : exec(`npm run ${task}`, ws.dir, true);
    if (status !== 0) {
      failed++;
      log(`quipu run ${task}: ${ws.path} failed`);
    }
  }
  log(`quipu run ${task}: ${ran} workspace(s), ${failed} failed`);
  return failed ? 1 : 0;
}

function defaultExec(command, cwd) {
  return spawnSync(command, { cwd, shell: true, stdio: 'inherit' }).status;
}
