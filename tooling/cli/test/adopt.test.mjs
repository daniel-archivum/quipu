import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { runCheck, CHECKS } from '@quipu/checks';
import { detect, parseIgnore } from '../src/adopt/detect.mjs';
import { adopt, update, undo, prune } from '../src/adopt/adopt.mjs';
import { runTask, affected } from '../src/run.mjs';

const ORIGINAL_AGENTS = '# Our rules\n\nBe kind.\n';

/** An existing repository, not born with Quipu: no npm workspaces, a Python API, a SPA, a library. */
function legacy(extra = {}) {
  const root = mkdtempSync(join(tmpdir(), 'quipu-adopt-'));
  const files = {
    'api/pyproject.toml': '[project]\nname = "api"\ndependencies = ["fastapi"]\n[tool.ruff]\nline-length = 100\n[tool.pytest.ini_options]\ntestpaths = ["tests"]\n',
    'api/Dockerfile': 'FROM python:3.13\n',
    'api/app/main.py': 'x = 1\n',
    'api/tests/test_main.py': 'def test_x():\n    assert True\n',
    'web/package.json': JSON.stringify({ name: 'web', scripts: { build: 'vite build', lint: 'eslint .', test: 'vitest' } }),
    'web/vite.config.ts': 'export default {}\n',
    'web/src/main.ts': 'console.log(import.meta.env.VITE_API_URL)\n',
    'lib/shared/package.json': JSON.stringify({ name: 'shared' }),
    'lib/shared/index.js': 'export const a = 1\n',
    'compose.yaml': 'services:\n  api:\n    build: ./api\n    ports:\n      - "8000:8000"\n',
    'doc/adr/0001-record-architecture-decisions.md': '# 1. Record architecture decisions\n',
    'AGENTS.md': ORIGINAL_AGENTS,
    ...extra,
  };
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const read = (root, p) => readFileSync(join(root, p), 'utf8');
const answerAll = (root) => {
  const file = join(root, '.quipu/answers.json');
  const data = JSON.parse(readFileSync(file, 'utf8'));
  for (const q of data.questions) q.answer = q.suggested;
  writeFileSync(file, JSON.stringify(data));
};

test('detection states what files say and marks what it deduced', () => {
  const d = detect(legacy());
  const byPath = Object.fromEntries(d.units.map((u) => [u.path, u]));
  assert.deepEqual(Object.keys(byPath).sort(), ['api', 'lib/shared', 'web']);
  assert.deepEqual(byPath.api.kind, { value: 'service', evidence: 'api/Dockerfile', confidence: 'detected' });
  assert.equal(byPath.api.type.confidence, 'inferred');
  assert.deepEqual(byPath.api.tasks, { lint: 'ruff check .', test: 'pytest' });
  assert.equal(byPath.web.kind.value, 'app');
  assert.equal(byPath['lib/shared'].kind.confidence, 'inferred');
  assert.deepEqual(d.adrs, [{ dir: 'doc/adr', count: 1, format: 'numbered' }]);
  assert.deepEqual(d.agents, ['AGENTS.md']);
});

test('.quipuignore hides folders from detection', () => {
  const root = legacy({ '.quipuignore': 'lib/\n' });
  assert.ok(!detect(root).units.some((u) => u.path === 'lib/shared'));
  const [m] = parseIgnore('*.log');
  assert.ok(m('a/b/c.log') && !m('a/b/c.txt'));
});

test('a single project at the root is one unit', () => {
  const root = mkdtempSync(join(tmpdir(), 'quipu-adopt-'));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ name: 'solo', scripts: { test: 'node --test' } }));
  writeFileSync(join(root, 'Dockerfile'), 'FROM node:22\n');
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src/server.mjs'), 'export {}\n');
  assert.deepEqual(detect(root).units.map((u) => [u.path, u.kind.value]), [['.', 'service']]);
});

test('adopt writes only new files, records today problems and leaves every check green', () => {
  const root = legacy();
  const r = adopt(root, { level: 1, lang: 'pt-BR', resolve: false });
  const config = JSON.parse(read(root, 'quipu.config.json'));
  assert.equal(config.adrDir, 'doc/adr', 'existing numbered ADRs are kept, with their numbering');
  assert.deepEqual(config.adoption, { level: 1, adr: '0002', baseline: '.quipu/baseline.json' });
  assert.deepEqual(config.workspaces.map((w) => w.path), ['api', 'web'], 'only what the files state is configured');
  assert.ok(existsSync(join(root, 'doc/adr/0002-adopt-quipu-at-level-1.md')));
  assert.ok(existsSync(join(root, 'architecture/services/api.md')));
  assert.ok(existsSync(join(root, '.quipu/tooling/checks/bin/quipu-check.mjs')));
  assert.ok(!existsSync(join(root, '.quipu/tooling/checks/test')));
  assert.ok(read(root, 'AGENTS.md').startsWith(ORIGINAL_AGENTS), 'the team\'s instructions stay first and intact');
  assert.match(read(root, 'CLAUDE.md'), /@AGENTS\.md/);
  assert.ok(r.count > 0);
  assert.ok(r.questions.some((q) => q.id === 'kind:lib/shared' && q.suggested === 'package' && q.answer === null));
  const checks = r.baseline.map((e) => e.check);
  assert.ok(checks.includes('compose-ports') && checks.includes('public-env'));
  for (const name of CHECKS) {
    const errors = runCheck(name, root).filter((f) => f.level === 'error');
    assert.deepEqual(errors, [], `${name} has errors after adoption`);
  }
  assert.match(read(root, '.quipu/adoption-report.md'), /Relatório de adoção do Quipu/);
});

test('adopt refuses to run twice, and over documentation folders it would overwrite', () => {
  const root = legacy();
  adopt(root, { resolve: false });
  assert.throws(() => adopt(root, { resolve: false }), /already adopted/);
  const taken = legacy({ 'architecture/README.md': '# ours\n' });
  assert.throws(() => adopt(taken, { resolve: false }), /--docs-dir/);
  adopt(taken, { resolve: false, docsDir: 'docs/quipu' });
  assert.equal(read(taken, 'architecture/README.md'), '# ours\n');
  assert.ok(existsSync(join(taken, 'docs/quipu/architecture/services/api.md')));
  assert.match(read(taken, 'docs/quipu/architecture/README.md'), /docs\/quipu\/architecture\/_meta\/map\.yaml/);
});

test('a dry run writes nothing', () => {
  const root = legacy();
  const r = adopt(root, { resolve: false, dryRun: true });
  assert.ok(r.files.includes('quipu.config.json'));
  assert.ok(!existsSync(join(root, 'quipu.config.json')) && !existsSync(join(root, '.quipu')));
});

test('update applies answers; the new unit debt enters the baseline under the adoption ADR', () => {
  const root = legacy();
  adopt(root, { resolve: false });
  answerAll(root);
  const r = update(root);
  assert.deepEqual(r.added.map((e) => [e.path, e.kind]), [['lib/shared', 'package']]);
  assert.equal(r.open, 0);
  const config = JSON.parse(read(root, 'quipu.config.json'));
  assert.equal(config.workspaces.find((w) => w.path === 'api').type, 'api');
  const baseline = JSON.parse(read(root, '.quipu/baseline.json')).findings;
  assert.ok(baseline.some((e) => e.message.startsWith('lib/shared: ') && e.adr === '0002'));
  assert.ok(!baseline.some((e) => /service needs "quipu.type"/.test(e.message)), 'answered type was pruned');
  for (const name of CHECKS) {
    assert.deepEqual(runCheck(name, root).filter((f) => f.level === 'error'), [], `${name} after update`);
  }
});

test('prune only removes: a fixed problem leaves the baseline', () => {
  const root = legacy();
  adopt(root, { resolve: false });
  writeFileSync(join(root, 'compose.yaml'), 'services:\n  api:\n    build: ./api\n    ports:\n      - "127.0.0.1:8000:8000"\n');
  const before = JSON.parse(read(root, '.quipu/baseline.json')).findings.length;
  const r = prune(root);
  assert.equal(r.removed, 1);
  assert.equal(r.list.length, before - 1);
});

test('undo removes what adoption added and keeps what the team edited', () => {
  const root = legacy();
  adopt(root, { resolve: false });
  writeFileSync(join(root, 'architecture/services/api.md'), '# api\n\nVerified by the team.\n');
  const r = undo(root);
  assert.deepEqual(r.kept, ['architecture/services/api.md']);
  assert.equal(read(root, 'AGENTS.md'), ORIGINAL_AGENTS);
  for (const p of ['quipu.config.json', '.quipu', 'CLAUDE.md', 'manual', 'product', 'doc/adr/0002-adopt-quipu-at-level-1.md']) {
    assert.ok(!existsSync(join(root, p)), `${p} should be gone`);
  }
  assert.ok(existsSync(join(root, 'doc/adr/0001-record-architecture-decisions.md')));
});

test('the GitHub workflow is added only to GitHub repositories and never replaces one', () => {
  const plain = legacy();
  adopt(plain, { resolve: false });
  assert.ok(!existsSync(join(plain, '.github/workflows/quipu.yml')));
  const gh = legacy({ '.github/workflows/ci.yml': 'name: ci\n' });
  execFileSync('git', ['init', '-q', '-b', 'trunk'], { cwd: gh });
  adopt(gh, { resolve: false });
  const wf = read(gh, '.github/workflows/quipu.yml');
  assert.match(wf, /branches: \[trunk\]/);
  assert.match(wf, /baseline --base/);
  assert.equal(read(gh, '.github/workflows/ci.yml'), 'name: ci\n');
});

test('quipu run uses declared commands and package scripts, and --base limits to what changed', () => {
  const root = legacy();
  adopt(root, { resolve: false });
  const calls = [];
  const status = runTask(root, 'test', { exec: (cmd, cwd) => { calls.push([cmd, cwd.slice(root.length + 1)]); return 0; }, log: () => {} });
  assert.equal(status, 0);
  assert.deepEqual(calls, [['pytest', 'api'], ['npm run test', 'web']]);
  const ws = [{ path: 'api' }, { path: 'web' }, { path: '.' }];
  assert.deepEqual(affected(ws, ['api/app/main.py']).map((w) => w.path), ['api', '.']);
  assert.deepEqual(affected(ws, []).map((w) => w.path), []);
});

test('an app at the root of a monorepo is a unit, and adoption leaves no problem of its own', () => {
  const root = legacy({
    'package.json': JSON.stringify({ name: 'mono', private: true, workspaces: ['services/*'], scripts: { lint: 'eslint .', test: 'vitest', build: 'vite build', security: 'audit' } }),
    'vite.config.ts': 'export default {}\n',
    'src/main.test.ts': 'export {}\n',
    'architecture/README.md': '# taken\n',
  });
  const r = adopt(root, { resolve: false, docsDir: 'docs/quipu' });
  assert.ok(r.entries.some((e) => e.path === '.' && e.kind === 'app'));
  const ours = r.baseline.filter((e) => e.file.startsWith('docs/quipu/') || e.file.startsWith('.quipu/') || e.file.startsWith('architecture/'));
  assert.deepEqual(ours, [], 'adoption must not baseline problems in the files it wrote');
});
