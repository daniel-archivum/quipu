import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { runCheck, CHECKS } from '@quipu/checks';
import { newApp, newPackage, newService } from '../src/workspace.mjs';
import { project } from './helpers.mjs';

const PY = process.platform === 'win32' ? 'python' : 'python3';
const hasPytest = spawnSync(PY, ['-c', 'import pytest'], { stdio: 'ignore' }).status === 0;
const files = (root, list) => list.map((f) => relative(root, f).split('\\').join('/'));

function generateAll() {
  const root = project();
  for (const type of ['api', 'worker', 'scheduled-job']) {
    newService(root, `node-${type}`, { type, lang: 'node', port: 8080 });
    newService(root, `py-${type}`, { type, lang: 'python', port: 8090 });
  }
  newApp(root, 'web');
  newPackage(root, 'contracts');
  return root;
}

test('every generated workspace passes every Quipu check', () => {
  const root = generateAll();
  const errors = CHECKS.flatMap((c) => runCheck(c, root)).filter((f) => f.level === 'error');
  assert.deepEqual(errors, []);
});

test('an api service gets only its own files, with the name and port filled in', () => {
  const root = project();
  const out = files(root, newService(root, 'billing', { type: 'api', port: 8181 }));
  assert.deepEqual(out, [
    'services/billing/Dockerfile',
    'services/billing/README.md',
    'services/billing/compose.yaml',
    'services/billing/package.json',
    'services/billing/src/app.mjs',
    'services/billing/src/main.mjs',
    'services/billing/test/app.test.mjs',
    'architecture/services/billing.md',
    'architecture/_meta/map.yaml',
  ]);
  const compose = readFileSync(join(root, 'services/billing/compose.yaml'), 'utf8');
  assert.match(compose, /"127\.0\.0\.1:8181:8181"/);
  const pkg = JSON.parse(readFileSync(join(root, 'services/billing/package.json'), 'utf8'));
  assert.deepEqual(pkg.quipu, { kind: 'service', type: 'api' });
});

test('workers and scheduled jobs publish no port', () => {
  const root = project();
  newService(root, 'mailer', { type: 'worker' });
  assert.doesNotMatch(readFileSync(join(root, 'services/mailer/compose.yaml'), 'utf8'), /^\s+ports:/m);
});

test('generated Node services pass their own tests', () => {
  const root = generateAll();
  for (const type of ['api', 'worker', 'scheduled-job']) {
    const r = spawnSync(process.execPath, ['--test', 'test/'], { cwd: join(root, 'services', `node-${type}`), encoding: 'utf8' });
    assert.equal(r.status, 0, `node-${type}: ${r.stdout}${r.stderr}`);
  }
  const pkg = spawnSync(process.execPath, ['--test', 'test/'], { cwd: join(root, 'packages', 'contracts'), encoding: 'utf8' });
  assert.equal(pkg.status, 0, pkg.stdout);
});

test('generated Python services pass their own tests', { skip: !hasPytest && 'pytest not installed' }, () => {
  const root = generateAll();
  for (const type of ['api', 'worker', 'scheduled-job']) {
    const r = spawnSync(PY, ['-m', 'pytest', 'tests/unit', '-q', '-p', 'no:cacheprovider'], { cwd: join(root, 'services', `py-${type}`), encoding: 'utf8' });
    assert.equal(r.status, 0, `py-${type}: ${r.stdout}${r.stderr}`);
  }
});

test('invalid input is refused and nothing is overwritten', () => {
  const root = project();
  assert.throws(() => newService(root, 'Bad_Name'), /invalid name/);
  assert.throws(() => newService(root, 'ok-name', { type: 'cron' }), /--type must be one of/);
  assert.throws(() => newService(root, 'ok-name', { lang: 'cobol' }), /--lang must be one of/);
  assert.throws(() => newService(root, 'ok-name', { port: 80 }), /--port/);
  newService(root, 'ok-name');
  assert.throws(() => newService(root, 'ok-name'), /already exists/);
});
