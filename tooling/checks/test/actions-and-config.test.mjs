import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runCheck } from '../src/index.mjs';
import { repo } from './helpers.mjs';

const workflow = `jobs:\n  a:\n    steps:\n      - uses: actions/checkout@${'a'.repeat(40)} # v4\n      - uses: actions/setup-node@v4\n      - uses: ./.github/actions/local\n      - uses: docker://alpine:3\n`;

test('third-party actions must be pinned to a commit hash', () => {
  const root = repo({ '.github/workflows/ci.yml': workflow });
  const out = runCheck('actions-pinned', root);
  assert.deepEqual(out.map((f) => [f.line, f.level]), [[5, 'error']]);
});

test('a downgrade to warn needs an existing ADR', () => {
  const withoutAdr = repo({
    '.github/workflows/ci.yml': workflow,
    'quipu.config.json': { checks: { 'actions-pinned': { level: 'warn', adr: '0007' } } },
  });
  const out = runCheck('actions-pinned', withoutAdr);
  assert.equal(out[0].check, 'config');
  assert.equal(out[0].level, 'error');

  const withAdr = repo({
    '.github/workflows/ci.yml': workflow,
    'quipu.config.json': { adrDir: 'docs/adr', checks: { 'actions-pinned': { level: 'warn', adr: '7' } } },
    'docs/adr/0007-pin-later.md': '# x',
  });
  assert.deepEqual(runCheck('actions-pinned', withAdr).map((f) => f.level), ['warn']);
});
