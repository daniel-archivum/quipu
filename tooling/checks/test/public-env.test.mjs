import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runCheck } from '../src/index.mjs';
import { repo } from './helpers.mjs';

const app = { name: 'web', quipu: { kind: 'app' } };

test('allowlisted public variables pass', () => {
  const root = repo({
    'apps/web/package.json': app,
    'apps/web/public-env.json': [{ name: 'VITE_API_URL', reason: 'public URL of the API gateway' }],
    'apps/web/src/api.ts': 'fetch(import.meta.env.VITE_API_URL)',
  });
  assert.deepEqual(runCheck('public-env', root), []);
});

test('a public variable missing from the allowlist fails, in code and in .env files', () => {
  const root = repo({
    'apps/web/package.json': app,
    'apps/web/src/api.ts': '\nconst k = import.meta.env.VITE_STRIPE_KEY',
    'apps/web/.env.example': 'NEXT_PUBLIC_X=1\nSERVER_ONLY=2\n',
  });
  const out = runCheck('public-env', root).map((f) => [f.file, f.line, f.message.split(' ')[0]]);
  assert.deepEqual(out, [
    ['apps/web/.env.example', 1, '"NEXT_PUBLIC_X"'],
    ['apps/web/src/api.ts', 2, '"VITE_STRIPE_KEY"'],
  ]);
});

test('a secret-looking name fails even when listed', () => {
  const root = repo({
    'apps/web/package.json': app,
    'apps/web/public-env.json': [{ name: 'VITE_SERVICE_ROLE_KEY', reason: 'needed' }],
  });
  assert.match(runCheck('public-env', root)[0].message, /looks like a secret/);
});

test('services are not checked: only apps reach the browser', () => {
  const root = repo({
    'services/api/package.json': { name: 'api', quipu: { kind: 'service', type: 'api' } },
    'services/api/src/a.ts': 'process.env.VITE_ANYTHING',
  });
  assert.deepEqual(runCheck('public-env', root), []);
});
