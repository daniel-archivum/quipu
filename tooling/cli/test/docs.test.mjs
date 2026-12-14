import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { CHECKS, runCheck } from '@quipu/checks';
import { newApp, newService } from '../src/workspace.mjs';
import { newFeature } from '../src/docs.mjs';
import { addDocs } from '../src/ci.mjs';
import { project } from './helpers.mjs';

const names = (root, list) => list.map((f) => relative(root, f).split('\\').join('/'));
const errors = (root, checks = CHECKS) => checks.flatMap((c) => runCheck(c, root)).filter((f) => f.level === 'error');

test('a new service is born with its architecture document, already in the map', () => {
  const root = project();
  newService(root, 'billing');
  const map = readFileSync(join(root, 'architecture/_meta/map.yaml'), 'utf8');
  assert.match(map, /- doc: architecture\/services\/billing.md\n {4}sources: \[services\/billing\/\*\*\]/);
  assert.match(readFileSync(join(root, 'architecture/services/billing.md'), 'utf8'), /Status: planned/);
  assert.deepEqual(errors(root), []);
});

test('architecture documents follow the configured language', () => {
  const root = project({ language: 'pt-BR' });
  newApp(root, 'web');
  assert.match(readFileSync(join(root, 'architecture/apps/web.md'), 'utf8'), /Estado: planejado/);
});

test('add docs creates the guides, the maps and the features file in the chosen language', () => {
  const root = project();
  const out = names(root, addDocs(root, 'es'));
  assert.deepEqual(out.sort(), [
    'architecture/README.md', 'architecture/_meta/map.yaml', 'manual/README.md',
    'manual/_meta/map.yaml', 'product/features.json',
  ]);
  assert.match(readFileSync(join(root, 'manual/README.md'), 'utf8'), /# Manual del usuario/);
  assert.deepEqual(errors(root), []);
});

test('a new user feature gets a section in every manual language, mapped to its code', () => {
  const root = project({ docs: { manualLanguages: ['en', 'pt-BR', 'es'] } });
  newService(root, 'billing');
  const out = names(root, newFeature(root, 'invoices.issue', 'Issue an invoice', { sources: ['services/billing/**'] }));
  assert.deepEqual(out, [
    'product/features.json',
    'manual/en/invoices/issue.md', 'manual/_meta/map.yaml',
    'manual/pt-BR/invoices/issue.md', 'manual/es/invoices/issue.md',
  ]);
  assert.match(readFileSync(join(root, 'manual/pt-BR/invoices/issue.md'), 'utf8'), /## Cenário: Issue an invoice/);
  assert.deepEqual(errors(root, [...CHECKS, 'manual-coverage']), []);
  const drift = runCheck('docs-drift', root, { files: ['services/billing/src/app.mjs'] });
  assert.deepEqual(drift.map((f) => f.file).sort(), [
    'architecture/services/billing.md',
    'manual/en/invoices/issue.md', 'manual/es/invoices/issue.md', 'manual/pt-BR/invoices/issue.md',
  ]);
});

test('internal features are registered without a manual section', () => {
  const root = project();
  const out = names(root, newFeature(root, 'billing.reconcile', 'Nightly reconciliation', { audience: 'internal' }));
  assert.deepEqual(out, ['product/features.json']);
  assert.equal(existsSync(join(root, 'manual')), false);
});

test('a user feature added to the features file by hand, without a section, blocks', () => {
  const root = project();
  newFeature(root, 'invoices.issue', 'Issue an invoice');
  const features = JSON.parse(readFileSync(join(root, 'product/features.json'), 'utf8'));
  features.push({ id: 'invoices.export', name: 'Export', audience: 'user' });
  writeFileSync(join(root, 'product/features.json'), JSON.stringify(features));
  const out = runCheck('manual-coverage', root);
  assert.equal(out.length, 1);
  assert.match(out[0].message, /invoices.export/);
});

test('invalid features are refused', () => {
  const root = project();
  assert.throws(() => newFeature(root, 'Issue', 'x'), /invalid feature id/);
  assert.throws(() => newFeature(root, 'a.b', 'x', { audience: 'everyone' }), /--audience/);
  newFeature(root, 'a.b', 'x');
  assert.throws(() => newFeature(root, 'a.b', 'y'), /already exists/);
});
