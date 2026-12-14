import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runCheck } from '../src/index.mjs';
import { shortSyntaxHost } from '../src/compose-ports.mjs';
import { repo } from './helpers.mjs';

test('short syntax host parsing', () => {
  assert.equal(shortSyntaxHost('"127.0.0.1:8080:80"'), '127.0.0.1');
  assert.equal(shortSyntaxHost('8080:80'), null);
  assert.equal(shortSyntaxHost('80'), null);
  assert.equal(shortSyntaxHost('0.0.0.0:8080:80'), '0.0.0.0');
  assert.equal(shortSyntaxHost('[::1]:8080:80'), '[::1]');
});

const compose = (ports) => `services:\n  api:\n    image: x\n    ports:\n${ports}\n    environment:\n      A: b\n`;

test('loopback ports pass, public ones fail with their line', () => {
  const root = repo({
    'services/api/docker-compose.yml': compose('      - "127.0.0.1:8080:8080"\n      - "9090:9090"\n      - 0.0.0.0:7070:7070'),
  });
  const out = runCheck('compose-ports', root);
  assert.deepEqual(out.map((f) => [f.file, f.line]), [
    ['services/api/docker-compose.yml', 6],
    ['services/api/docker-compose.yml', 7],
  ]);
});

test('long syntax needs host_ip on loopback', () => {
  const ok = repo({ 'compose.yaml': compose('      - target: 80\n        published: 8080\n        host_ip: 127.0.0.1') });
  assert.deepEqual(runCheck('compose-ports', ok), []);
  const bad = repo({ 'compose.yaml': compose('      - target: 80\n        published: 8080') });
  assert.equal(runCheck('compose-ports', bad).length, 1);
});

test('an exception needs an ADR that exists', () => {
  const line = '      - "443:443" # quipu: public-port ADR-0007';
  const without = repo({ 'compose.yml': compose(line) });
  assert.match(runCheck('compose-ports', without)[0].message, /ADR-0007, which does not exist/);
  const withAdr = repo({ 'compose.yml': compose(line), 'architecture/decisions/0007-public-ingress.md': '# x' });
  assert.deepEqual(runCheck('compose-ports', withAdr), []);
});

test('files that are not compose files are ignored', () => {
  const root = repo({ 'config/ports.yml': compose('      - "9090:9090"') });
  assert.deepEqual(runCheck('compose-ports', root), []);
});
