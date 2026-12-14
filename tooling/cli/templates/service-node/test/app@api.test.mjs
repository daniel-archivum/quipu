import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/app.mjs';

test('health answers ok', async () => {
  assert.deepEqual(await handle('GET', '/health'), { status: 200, body: { status: 'ok', service: '{{name}}' } });
});

test('unknown routes answer 404', async () => {
  assert.equal((await handle('GET', '/nope')).status, 404);
});
