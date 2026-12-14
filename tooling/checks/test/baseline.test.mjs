import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { runCheck } from '../src/index.mjs';
import { applyBaseline, writeBaseline, readBaseline } from '../src/baseline.mjs';
import { listWorkspaces } from '../src/workspaces.mjs';
import { repo } from './helpers.mjs';

const OPEN_PORT = 'services:\n  db:\n    image: postgres\n    ports:\n      - "5432:5432"\n';
const ADR = { 'docs/adr/0001-adopt-quipu-at-level-1.md': '# ADR-0001\n' };

function adopted(level, files = {}) {
  return repo({
    'quipu.config.json': { adrDir: 'docs/adr', adoption: { level, adr: '0001' } },
    ...ADR,
    ...files,
  });
}

function git(root, ...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
}

test('a problem in the baseline warns, the same problem elsewhere blocks', () => {
  const root = adopted(1, { 'compose.yaml': OPEN_PORT });
  writeBaseline(root, '.quipu/baseline.json', runCheck('compose-ports', root, { raw: true }));
  assert.deepEqual(runCheck('compose-ports', root).map((f) => f.level), ['warn']);
  writeFileSync(join(root, 'compose.other.yaml'), OPEN_PORT);
  const levels = runCheck('compose-ports', root).map((f) => `${f.file}:${f.level}`).sort();
  assert.deepEqual(levels, ['compose.other.yaml:error', 'compose.yaml:warn']);
});

test('the baseline ignores line numbers, so editing above an old problem does not make it new', () => {
  const root = adopted(1, { 'compose.yaml': OPEN_PORT });
  writeBaseline(root, '.quipu/baseline.json', runCheck('compose-ports', root, { raw: true }));
  writeFileSync(join(root, 'compose.yaml'), `# a comment\n# another\n${OPEN_PORT}`);
  assert.deepEqual(runCheck('compose-ports', root).map((f) => f.level), ['warn']);
});

test('a repeated problem in the same file counts: one more occurrence blocks', () => {
  const found = [1, 2].map(() => ({ check: 'secrets', file: 'a.env', message: 'possible secret (aws)', level: 'error' }));
  const baseline = { findings: [{ check: 'secrets', file: 'a.env', message: 'possible secret (aws)', count: 1 }] };
  const out = applyBaseline('secrets', found, baseline, '.quipu/baseline.json');
  assert.deepEqual(out.map((f) => f.level).sort(), ['error', 'warn']);
});

test('a fixed problem is reported so the baseline can be pruned', () => {
  const baseline = { findings: [{ check: 'compose-ports', file: 'compose.yaml', message: 'x', count: 1 }] };
  const out = applyBaseline('compose-ports', [], baseline, '.quipu/baseline.json');
  assert.equal(out.length, 1);
  assert.equal(out[0].level, 'warn');
  assert.match(out[0].message, /fixed since the baseline/);
  assert.equal(applyBaseline('compose-ports', [], baseline, 'b', { complete: false }).length, 0);
});

test('level 0 only observes; level 1 blocks new problems except in documentation', () => {
  const zero = adopted(0, { 'compose.yaml': OPEN_PORT });
  assert.deepEqual(runCheck('compose-ports', zero).map((f) => f.level), ['warn']);
  const one = adopted(1, {
    'compose.yaml': OPEN_PORT,
    'architecture/_meta/map.yaml': 'version: 1\nsections:\n  - doc: architecture/missing.md\n    sources: [compose.yaml]\n',
  });
  assert.deepEqual(runCheck('compose-ports', one).map((f) => f.level), ['error']);
  assert.ok(runCheck('docs-map', one).every((f) => f.level === 'warn'));
});

test('an adoption level without an existing ADR is an error', () => {
  const root = repo({ 'quipu.config.json': { adrDir: 'docs/adr', adoption: { level: 1, adr: '0042' } } });
  assert.ok(runCheck('secrets', root).some((f) => f.check === 'config' && /no existing ADR/.test(f.message)));
});

test('the baseline check: growth needs an ADR, the adoption itself does not', () => {
  const root = adopted(1, { 'compose.yaml': OPEN_PORT });
  git(root, 'init', '-q', '-b', 'main');
  git(root, '-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'before');
  writeBaseline(root, '.quipu/baseline.json', runCheck('compose-ports', root, { raw: true }));
  // No baseline on the base branch: this is the adoption, nothing to compare.
  assert.deepEqual(runCheck('baseline', root, { base: 'HEAD' }), []);
  git(root, 'add', '-A');
  git(root, '-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-q', '-m', 'adopt');
  const data = readBaseline(root, '.quipu/baseline.json');
  data.findings.push({ check: 'secrets', file: 'x.env', message: 'possible secret (x)', count: 1 });
  writeFileSync(join(root, '.quipu/baseline.json'), JSON.stringify(data));
  assert.match(runCheck('baseline', root, { base: 'HEAD' })[0].message, /grew without an ADR/);
  data.findings.at(-1).adr = '0001';
  writeFileSync(join(root, '.quipu/baseline.json'), JSON.stringify(data));
  assert.deepEqual(runCheck('baseline', root, { base: 'HEAD' }), []);
});

test('level 3 requires an empty baseline', () => {
  const root = adopted(3, { 'compose.yaml': OPEN_PORT });
  mkdirSync(join(root, '.quipu'), { recursive: true });
  writeBaseline(root, '.quipu/baseline.json', runCheck('compose-ports', root, { raw: true }));
  assert.match(runCheck('baseline', root)[0].message, /level 3 requires an empty baseline/);
});

test('workspaces declared in quipu.config.json join the task contract, without a package.json', () => {
  const root = repo({
    'package.json': { name: 'legacy' },
    'quipu.config.json': { workspaces: [{ path: 'api', kind: 'service', type: 'api', tasks: { lint: 'ruff check .', test: 'pytest' } }] },
    'api/app/main.py': 'x = 1\n',
    'api/tests/test_main.py': 'def test_x():\n    assert True\n',
  });
  const [ws] = listWorkspaces(root);
  assert.equal(ws.path, 'api');
  assert.equal(ws.tasks.test, 'pytest');
  const found = runCheck('task-contract', root);
  assert.deepEqual(found.map((f) => `${f.file} ${f.message}`), ['quipu.config.json api: missing task "security"']);
});
