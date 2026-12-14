import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { adrExists, checkLevel, loadConfig } from './config.mjs';
import { listWorkspaces } from './workspaces.mjs';
import { checkTaskContract } from './task-contract.mjs';
import { checkBoundaries } from './boundaries.mjs';
import { checkComposePorts } from './compose-ports.mjs';
import { checkPublicEnv } from './public-env.mjs';
import { scanSecrets } from './secrets.mjs';
import { checkActionsPinned } from './actions-pinned.mjs';
import { finding } from './util.mjs';

export const CHECKS = ['task-contract', 'boundaries', 'compose-ports', 'public-env', 'secrets', 'actions-pinned'];

/** Runs one check against the repository at `root`, applying the configured level. */
export function runCheck(name, root, options = {}) {
  root = resolve(root);
  const config = loadConfig(root);
  const { level, problem } = checkLevel(root, config, name);
  const results = [];
  if (problem) results.push(finding('config', 'quipu.config.json', problem));
  const workspaces = () => listWorkspaces(root);
  let found;
  switch (name) {
    case 'task-contract': found = checkTaskContract(workspaces()); break;
    case 'boundaries': found = checkBoundaries(root, workspaces()); break;
    case 'compose-ports': found = checkComposePorts(root, { adrExists: (id) => adrExists(root, config, id) }); break;
    case 'public-env': found = checkPublicEnv(root, workspaces()); break;
    case 'secrets': found = scanSecrets(root, resolve(root, options.path ?? '.')); break;
    case 'dist-secrets': {
      const dirs = options.path
        ? [resolve(root, options.path)]
        : workspaces().filter((w) => w.kind === 'app').map((w) => join(w.dir, 'dist')).filter(existsSync);
      found = dirs.flatMap((d) => scanSecrets(root, d, { check: 'dist-secrets', all: true }));
      break;
    }
    case 'actions-pinned': found = checkActionsPinned(root); break;
    default: throw new Error(`unknown check "${name}"`);
  }
  return results.concat(found.map((f) => ({ ...f, level: level === 'warn' ? 'warn' : f.level })));
}
