import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runCheck } from '../src/index.mjs';
import { repo, service } from './helpers.mjs';

test('services that only use packages pass', () => {
  const root = repo({
    'packages/contracts/package.json': { name: 'contracts', quipu: { kind: 'package' } },
    'services/a/package.json': service('a', { dependencies: { contracts: '*' } }),
    'services/a/src/index.mjs': "import { x } from 'contracts';\nimport { y } from './local.mjs';\n",
  });
  assert.deepEqual(runCheck('boundaries', root), []);
});

test('a service depending on another service fails', () => {
  const root = repo({
    'services/a/package.json': service('a', { dependencies: { b: '*' } }),
    'services/b/package.json': service('b'),
  });
  const [f] = runCheck('boundaries', root);
  assert.equal(f.file, 'services/a/package.json');
  assert.match(f.message, /depends on service "b"/);
});

test('a relative import that leaves the workspace fails, with its line', () => {
  const root = repo({
    'services/a/package.json': service('a'),
    'services/a/src/index.ts': "// header\nimport { db } from '../../b/src/db';\n",
    'services/b/package.json': service('b'),
  });
  const [f] = runCheck('boundaries', root);
  assert.equal(f.file, 'services/a/src/index.ts');
  assert.equal(f.line, 2);
});

test('dependency cycles between workspaces are reported once', () => {
  const root = repo({
    'packages/x/package.json': { name: 'x', quipu: { kind: 'package' }, dependencies: { y: '*' } },
    'packages/y/package.json': { name: 'y', quipu: { kind: 'package' }, dependencies: { x: '*' } },
  });
  const out = runCheck('boundaries', root);
  assert.equal(out.length, 1);
  assert.match(out[0].message, /dependency cycle: x -> y -> x/);
});
