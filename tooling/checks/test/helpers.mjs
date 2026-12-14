import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

/** Creates a throwaway repository from a `{ "path": content }` map. Objects become JSON. */
export function repo(files) {
  const root = mkdtempSync(join(tmpdir(), 'quipu-check-'));
  const all = { 'package.json': { name: 'root', private: true, workspaces: ['apps/*', 'services/*', 'packages/*'] }, ...files };
  for (const [path, content] of Object.entries(all)) {
    const full = join(root, path);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
  return root;
}

export const SCRIPTS = { lint: 'x', test: 'x', security: 'x' };

export function service(name, extra = {}) {
  return { name, quipu: { kind: 'service', type: 'api' }, scripts: SCRIPTS, ...extra };
}

/** Builds fake credentials at runtime so this file never contains a literal one. */
export const fake = {
  awsKey: () => 'AKIA' + 'Q'.repeat(16),
  githubToken: () => 'ghp_' + 'a1'.repeat(18),
  privateKeyHeader: () => '-----BEGIN ' + 'RSA PRIVATE KEY-----',
  jwt: (role) => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ role, iss: 'test', exp: 9999999999 })}.${'s'.repeat(43)}`;
  },
};
