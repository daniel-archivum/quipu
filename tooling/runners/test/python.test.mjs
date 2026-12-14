import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plan } from '../python.mjs';

const RUNNER = fileURLToPath(new URL('../python.mjs', import.meta.url));
const PY = process.platform === 'win32' ? 'python' : 'python3';
const hasPytest = spawnSync(PY, ['-c', 'import pytest'], { stdio: 'ignore' }).status === 0;

function project(files) {
  const dir = mkdtempSync(join(tmpdir(), 'quipu-py-'));
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return dir;
}

function run(task, cwd, env = {}) {
  const base = { ...process.env, QUIPU_PYTHON: PY };
  delete base.CI;
  return spawnSync(process.execPath, [RUNNER, task], { cwd, env: { ...base, ...env }, encoding: 'utf8' });
}

test('test runs tests/unit, test:integration runs tests/integration', () => {
  const dir = project({ 'tests/unit/test_a.py': '', 'tests/integration/test_b.py': '' });
  assert.equal(plan('test', dir, { QUIPU_PYTHON: 'py' }).steps[0][3], join('tests', 'unit'));
  assert.equal(plan('test:integration', dir, { QUIPU_PYTHON: 'py' }).steps[0][3], join('tests', 'integration'));
});

test('a task with no test folder fails instead of passing empty', () => {
  const dir = project({ 'app/main.py': '' });
  const r = run('test', dir);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /protects nothing/);
});

test('unknown tasks fail with the list of valid ones', () => {
  const r = run('deploy', project({}));
  assert.equal(r.status, 1);
  assert.match(r.stderr, /lint, typecheck, test, test:integration, security/);
});

test('passing and failing pytest suites set the exit code', { skip: !hasPytest && 'pytest not installed' }, () => {
  const ok = project({ 'tests/unit/test_ok.py': 'def test_ok():\n    assert 1 + 1 == 2\n' });
  assert.equal(run('test', ok).status, 0);
  const bad = project({ 'tests/unit/test_bad.py': 'def test_bad():\n    assert False\n' });
  assert.notEqual(run('test', bad).status, 0);
});

test('a folder where pytest collects nothing fails', { skip: !hasPytest && 'pytest not installed' }, () => {
  const dir = project({ 'tests/unit/helpers.py': 'x = 1\n' });
  assert.equal(run('test', dir).status, 1);
});

test('security without pip-audit warns locally and fails in CI', () => {
  const dir = project({ 'app/main.py': 'x = 1\n' });
  const local = run('security', dir);
  if (/pip-audit is not installed/.test(local.stderr)) {
    assert.equal(local.status, 0);
    assert.equal(run('security', dir, { CI: 'true' }).status, 1);
  } else {
    assert.equal(local.status, 0);
  }
});
