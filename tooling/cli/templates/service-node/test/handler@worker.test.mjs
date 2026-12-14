import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleMessage } from '../src/handler.mjs';
import { processWithRetry } from '../src/main.mjs';

test('the same message handled twice has the effect of once', async () => {
  const seen = new Set();
  assert.equal((await handleMessage({ id: 'm1' }, { seen })).status, 'done');
  assert.equal((await handleMessage({ id: 'm1' }, { seen })).status, 'duplicate');
});

test('a message that keeps failing goes to the dead-letter queue', async () => {
  const failing = async () => { throw new Error('boom'); };
  const result = await processWithRetry({ id: 'm2' }, failing, { baseDelayMs: 0 });
  assert.equal(result.status, 'dead-letter');
});
