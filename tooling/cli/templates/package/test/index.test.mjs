import { test } from 'node:test';
import assert from 'node:assert/strict';
import { version } from '../src/index.mjs';

test('exposes its version', () => {
  assert.equal(version(), '0.0.0');
});
