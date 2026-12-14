#!/usr/bin/env node
// Runs a task of Quipu's task contract for a Python workspace, so Turborepo can treat a
// Python service exactly like a JavaScript one (principles §4). Run from the workspace folder:
//   quipu-run-python lint|typecheck|test|test:integration|security
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

export function pythonFor(cwd, env = process.env) {
  if (env.QUIPU_PYTHON) return env.QUIPU_PYTHON;
  const venv = join(cwd, '.venv', process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
  return existsSync(venv) ? venv : process.platform === 'win32' ? 'python' : 'python3';
}

function has(python, module, cwd) {
  return spawnSync(python, ['-c', `import ${module}`], { cwd, stdio: 'ignore' }).status === 0;
}

/** Returns the commands a task runs, or an error message when it cannot run. */
export function plan(task, cwd, env = process.env) {
  const py = pythonFor(cwd, env);
  const testDir = (kind) => {
    const specific = join('tests', kind);
    if (existsSync(join(cwd, specific))) return specific;
    return kind === 'unit' && existsSync(join(cwd, 'tests')) ? 'tests' : null;
  };
  switch (task) {
    case 'lint':
      return { steps: [[py, '-m', 'ruff', 'check', '.']], needs: ['ruff'] };
    case 'typecheck':
      return { steps: [[py, '-m', 'mypy', '.']], needs: ['mypy'] };
    case 'test':
    case 'test:integration': {
      const dir = testDir(task === 'test' ? 'unit' : 'integration');
      if (!dir) return { error: `no tests/${task === 'test' ? 'unit' : 'integration'} folder: a task with nothing to run protects nothing` };
      return { steps: [[py, '-m', 'pytest', dir, '-q', '-p', 'no:cacheprovider']], needs: ['pytest'] };
    }
    case 'security': {
      const audit = has(py, 'pip_audit', cwd);
      const steps = [[process.execPath, new URL('../checks/bin/quipu-check.mjs', import.meta.url).pathname, 'secrets', '--path', '.']];
      if (audit) steps.push([py, '-m', 'pip_audit', '--strict', '--progress-spinner', 'off']);
      const missingAudit = audit ? null
        : 'pip-audit is not installed, so dependencies were not audited';
      return { steps, needs: [], missingAudit };
    }
    default:
      return { error: `unknown task "${task}" (lint, typecheck, test, test:integration, security)` };
  }
}

export function run(task, cwd = process.cwd(), env = process.env) {
  const p = plan(task, cwd, env);
  if (p.error) {
    console.error(`quipu-run-python: ${p.error}`);
    return 1;
  }
  const py = pythonFor(cwd, env);
  for (const mod of p.needs) {
    if (!has(py, mod, cwd)) {
      console.error(`quipu-run-python: "${mod}" is not installed for ${py}; install the workspace's dev dependencies`);
      return 1;
    }
  }
  for (const [cmd, ...args] of p.steps) {
    const r = spawnSync(cmd, args, { cwd, stdio: 'inherit', env });
    if (r.status === 5 && args.includes('pytest')) {
      console.error('quipu-run-python: pytest collected no tests');
      return 1;
    }
    if (r.status !== 0) return r.status ?? 1;
  }
  if (p.missingAudit) {
    // A degraded check must not pass in silence: it fails in CI and warns locally.
    if (env.CI) {
      console.error(`quipu-run-python: ${p.missingAudit} (fails in CI)`);
      return 1;
    }
    console.warn(`quipu-run-python: warning: ${p.missingAudit}`);
  }
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('quipu-run-python')) {
  process.exit(run(process.argv[2]));
}
