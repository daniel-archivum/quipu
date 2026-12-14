import { existsSync, readFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { finding, walk } from './util.mjs';

export const KINDS = ['app', 'service', 'package', 'tooling', 'infra'];
export const SERVICE_TYPES = ['api', 'worker', 'scheduled-job'];
const ALWAYS = ['lint', 'test', 'security'];

const TEST_FILE = [
  /\.test\.(mjs|cjs|js|jsx|ts|tsx|mts)$/,
  /\.spec\.(mjs|cjs|js|jsx|ts|tsx|mts)$/,
  /^test_.+\.py$/,
  /_test\.py$/,
  /_test\.go$/,
  /\.tftest\.hcl$/,
];

export function isTestFile(path) {
  const name = basename(path);
  return TEST_FILE.some((re) => re.test(name));
}

function hasTypes(dir) {
  if (existsSync(join(dir, 'tsconfig.json'))) return true;
  const pyproject = join(dir, 'pyproject.toml');
  return existsSync(pyproject) && /^\[tool\.mypy\]/m.test(readFileSync(pyproject, 'utf8'));
}

/**
 * Every workspace implements the same task contract (principles §4):
 * `lint`, `test` and `security` always; `typecheck` when the code is typed; `build` for apps;
 * `test:integration` when the workspace declares external dependencies. A workspace with a
 * `test` task but no test file fails too: an empty suite that passes protects nothing.
 */
export function checkTaskContract(workspaces) {
  const out = [];
  for (const ws of workspaces) {
    const file = ws.source ?? `${ws.path}/package.json`;
    // Declared workspaces share quipu.config.json: the path keeps each finding distinct.
    const at = ws.declared ? `${ws.path}: ` : '';
    const scripts = ws.manifest.scripts ?? {};
    if (!ws.kind) {
      out.push(finding('task-contract', file, `${at}missing "quipu.kind" (one of: ${KINDS.join(', ')})`));
      continue;
    }
    if (!KINDS.includes(ws.kind)) {
      out.push(finding('task-contract', file, `${at}unknown quipu.kind "${ws.kind}" (one of: ${KINDS.join(', ')})`));
      continue;
    }
    if (ws.kind === 'service' && !SERVICE_TYPES.includes(ws.manifest.quipu?.type)) {
      out.push(finding('task-contract', file, `${at}service needs "quipu.type" (one of: ${SERVICE_TYPES.join(', ')})`));
    }
    const required = [...ALWAYS];
    if (hasTypes(ws.dir)) required.push('typecheck');
    if (ws.kind === 'app') required.push('build');
    if (ws.manifest.quipu?.externalDependencies) required.push('test:integration');
    for (const task of required) {
      if (!scripts[task]) out.push(finding('task-contract', file, `${at}missing task "${task}"`));
    }
    if (scripts.test && !walk(ws.dir).some(isTestFile)) {
      out.push(finding('task-contract', ws.path, 'has a "test" task but no test file'));
    }
  }
  return out;
}
