import { test } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../src/job.mjs';

test('a run is keyed by its period', async () => {
  const now = new Date('2026-01-02T03:04:05Z');
  assert.deepEqual(await run({ now }), { period: '2026-01-02', status: 'done' });
});
