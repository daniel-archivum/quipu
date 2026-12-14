import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runCheck } from '../src/index.mjs';
import { scanText } from '../src/secrets.mjs';
import { fake, repo } from './helpers.mjs';

const ids = (text) => scanText(text).map((h) => h.id);

test('known credential formats are found', () => {
  assert.deepEqual(ids(`const k = "${fake.awsKey()}";`), ['aws-access-key-id']);
  assert.deepEqual(ids(fake.githubToken()), ['github-token']);
  assert.deepEqual(ids(fake.privateKeyHeader()), ['private-key']);
  assert.deepEqual(ids('DATABASE_URL=postgres://app:' + 'hunter2x' + '@db:5432/app'), ['connection-string-with-password']);
});

test('placeholders in connection strings are not secrets', () => {
  assert.deepEqual(ids('postgres://app:${DB_PASSWORD}@db/app'), []);
  assert.deepEqual(ids('postgres://app:<password>@db/app'), []);
  assert.deepEqual(ids('postgres://app:changeme@db/app'), []);
});

test('a JWT is a secret only when it grants a privileged role', () => {
  assert.deepEqual(ids(`KEY=${fake.jwt('service_role')}`), ['jwt-with-role-service_role']);
  assert.deepEqual(ids(`KEY=${fake.jwt('anon')}`), []);
});

test('a line can opt out explicitly', () => {
  assert.deepEqual(ids(`${fake.awsKey()} // quipu: allow-secret`), []);
});

test('the check reports file and line, and dist-secrets scans app build output', () => {
  const root = repo({
    'apps/web/package.json': { name: 'web', quipu: { kind: 'app' } },
    'apps/web/src/a.mjs': `\nexport const k = "${fake.awsKey()}";\n`,
  });
  mkdirSync(join(root, 'apps/web/dist'), { recursive: true });
  writeFileSync(join(root, 'apps/web/dist/index.js'), `var key="${fake.jwt('service_role')}"`);
  const secrets = runCheck('secrets', root);
  assert.deepEqual(secrets.map((f) => [f.file, f.line]), [['apps/web/src/a.mjs', 2]]);
  const dist = runCheck('dist-secrets', root);
  assert.deepEqual(dist.map((f) => [f.check, f.file]), [['dist-secrets', 'apps/web/dist/index.js']]);
});
