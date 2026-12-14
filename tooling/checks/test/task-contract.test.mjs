import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runCheck } from '../src/index.mjs';
import { repo, service, SCRIPTS } from './helpers.mjs';

const messages = (r) => r.map((f) => `${f.file}: ${f.message}`);

test('a compliant service passes', () => {
  const root = repo({
    'services/api/package.json': service('api'),
    'services/api/src/index.test.mjs': '',
  });
  assert.deepEqual(runCheck('task-contract', root), []);
});

test('missing tasks are reported one by one', () => {
  const root = repo({
    'services/api/package.json': service('api', { scripts: { test: 'x' } }),
    'services/api/test_app.py': '',
  });
  assert.deepEqual(messages(runCheck('task-contract', root)), [
    'services/api/package.json: missing task "lint"',
    'services/api/package.json: missing task "security"',
  ]);
});

test('a test task with no test file fails', () => {
  const root = repo({ 'services/api/package.json': service('api'), 'services/api/src/index.mjs': '' });
  assert.deepEqual(messages(runCheck('task-contract', root)), ['services/api: has a "test" task but no test file']);
});

test('test files inside node_modules do not count', () => {
  const root = repo({
    'packages/lib/package.json': { name: 'lib', quipu: { kind: 'package' }, scripts: SCRIPTS },
    'packages/lib/node_modules/dep/a.test.js': '',
  });
  assert.equal(runCheck('task-contract', root).length, 1);
});

test('typed code requires typecheck, apps require build, external dependencies require integration tests', () => {
  const root = repo({
    'apps/web/package.json': { name: 'web', quipu: { kind: 'app', externalDependencies: ['database'] }, scripts: SCRIPTS },
    'apps/web/tsconfig.json': '{}',
    'apps/web/src/a.test.ts': '',
  });
  assert.deepEqual(messages(runCheck('task-contract', root)), [
    'apps/web/package.json: missing task "typecheck"',
    'apps/web/package.json: missing task "build"',
    'apps/web/package.json: missing task "test:integration"',
  ]);
});

test('python with mypy configured requires typecheck', () => {
  const root = repo({
    'services/py/package.json': service('py'),
    'services/py/pyproject.toml': '[project]\nname="py"\n\n[tool.mypy]\nstrict = true\n',
    'services/py/tests/unit/test_x.py': '',
  });
  assert.deepEqual(messages(runCheck('task-contract', root)), ['services/py/package.json: missing task "typecheck"']);
});

test('kind and service type are required', () => {
  const root = repo({
    'packages/a/package.json': { name: 'a', scripts: SCRIPTS },
    'services/b/package.json': { name: 'b', quipu: { kind: 'service' }, scripts: SCRIPTS },
    'services/b/b.test.js': '',
  });
  const out = messages(runCheck('task-contract', root));
  assert.match(out[0], /packages\/a\/package.json: missing "quipu.kind"/);
  assert.match(out[1], /services\/b\/package.json: service needs "quipu.type"/);
});
