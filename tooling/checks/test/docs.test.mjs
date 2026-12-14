import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { runCheck } from '../src/index.mjs';
import { globToRegExp, parseJustifications, parseMap } from '../src/docs-map.mjs';
import { repo, service } from './helpers.mjs';

const MAP = 'version: 1\nsections:\n  - doc: architecture/services/billing.md\n    sources: [services/billing/**]\n';

test('globs: ** crosses folders, * does not', () => {
  assert.ok(globToRegExp('services/billing/**').test('services/billing/src/a.mjs'));
  assert.ok(globToRegExp('services/**/main.py').test('services/main.py'));
  assert.ok(globToRegExp('src/*.ts').test('src/a.ts'));
  assert.ok(!globToRegExp('src/*.ts').test('src/x/a.ts'));
});

test('the map accepts only its own shape', () => {
  assert.deepEqual(parseMap(MAP)[0].sources, ['services/billing/**']);
  assert.throws(() => parseMap('sections:\n  - doc: a.md\n    owner: me\n'), /unexpected line/);
});

test('justifications need the document and a real reason', () => {
  const j = parseJustifications('Intro\n- docs-unchanged: architecture/a.md — only a log message changed\ndocs-unchanged: b.md - ok\n');
  assert.deepEqual([...j.keys()], ['architecture/a.md']);
});

test('drift: code changed without its document blocks; updating or justifying clears it', () => {
  const root = repo({ 'architecture/_meta/map.yaml': MAP, 'architecture/services/billing.md': '# Billing' });
  const changed = ['services/billing/src/invoice.mjs'];
  const [f] = runCheck('docs-drift', root, { files: changed });
  assert.equal(f.check, 'architecture-drift');
  assert.equal(f.file, 'architecture/services/billing.md');
  assert.deepEqual(runCheck('docs-drift', root, { files: [...changed, 'architecture/services/billing.md'] }), []);
  const body = 'docs-unchanged: architecture/services/billing.md — renamed a private variable only';
  const options = { files: changed, body };
  assert.deepEqual(runCheck('docs-drift', root, options), []);
  assert.match(options.summaries[0].markdown, /Left unchanged on purpose[\s\S]*renamed a private variable/);
});

test('drift reads the changed files from git against the base', () => {
  const root = repo({ 'architecture/_meta/map.yaml': MAP, 'architecture/services/billing.md': '# Billing', 'services/billing/a.mjs': '1' });
  const git = (...a) => execFileSync('git', a, { cwd: root, stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'base');
  git('checkout', '-qb', 'feature');
  writeFileSync(join(root, 'services/billing/a.mjs'), '2');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qam', 'change');
  assert.equal(runCheck('docs-drift', root, { base: 'main' }).length, 1);
});

test('map integrity: missing documents and globs that match nothing', () => {
  const root = repo({ 'architecture/_meta/map.yaml': MAP });
  const out = runCheck('docs-map', root).map((f) => f.message);
  assert.match(out[0], /architecture\/services\/billing.md" does not exist/);
  assert.match(out[1], /"services\/billing\/\*\*".*matches no file/);
});

test('every service and app is described by some architecture document', () => {
  const root = repo({
    'architecture/_meta/map.yaml': MAP,
    'architecture/services/billing.md': '# Billing',
    'services/billing/package.json': service('billing'),
    'services/orders/package.json': service('orders'),
  });
  const out = runCheck('docs-map', root);
  assert.equal(out.length, 1);
  assert.match(out[0].message, /service "services\/orders" is not described/);
});

test('doc references: path, path:line and path::symbol must resolve', () => {
  const root = repo({
    'services/billing/src/invoice.py': 'class Invoice:\n    pass\n\ndef issue(invoice):\n    return invoice\n',
    'architecture/services/billing.md': [
      'Issued by `services/billing/src/invoice.py::issue` and `services/billing/src/invoice.py:4`.',
      'Broken: `services/billing/src/invoice.py:40`, `services/billing/src/invoice.py::refund`, `services/billing/src/gone.py`.',
    ].join('\n'),
  });
  const out = runCheck('doc-refs', root).map((f) => f.message);
  assert.equal(out.length, 3);
  assert.match(out[0], /past the end of the file \(6 lines\)/);
  assert.match(out[1], /"refund" is not defined/);
  assert.match(out[2], /gone.py" does not exist/);
});

const SECTION = `---
feature: invoices.issue
title: Issue an invoice
---

## What it is

An invoice is the bill your client receives.

## Scenario: Issue an invoice

**Preconditions**

- You are signed in as a finance user.

**Steps**

1. Open Invoices and click New invoice.

**Expected result**

The invoice appears in the list as Issued.

## Troubleshooting

### Issue an invoice

If the button is grey, ask an administrator for the finance role.
`;

test('a well-formed manual section passes', () => {
  const root = repo({ 'manual/en/invoices/issue.md': SECTION });
  assert.deepEqual(runCheck('manual-style', root), []);
});

test('manual style: jargon, code and missing parts are reported', () => {
  const bad = SECTION
    .replace('click New invoice.', 'call the `POST /invoices` endpoint.')
    .replace('**Expected result**', '**Result**')
    .replace('## Troubleshooting', '## Notes');
  const root = repo({ 'manual/en/invoices/issue.md': bad });
  const out = runCheck('manual-style', root).map((f) => f.message);
  assert.ok(out.some((m) => /missing "## Troubleshooting"/.test(m)));
  assert.ok(out.some((m) => /scenario 1 is missing "\*\*Expected result\*\*"/.test(m)));
  assert.ok(out.some((m) => /inline code/.test(m)));
  assert.ok(out.some((m) => /"endpoint" is code jargon/.test(m)));
});

test('manual style: preconditions never send the reader to another scenario', () => {
  const root = repo({
    'manual/en/invoices/issue.md': SECTION.replace('- You are signed in as a finance user.', '- Same as the previous scenario.'),
  });
  assert.match(runCheck('manual-style', root)[0].message, /preconditions refer to another scenario/);
});

test('manual style follows the configured languages and allowed terms', () => {
  const pt = SECTION.replace('## What it is', '## O que é').replace('## Scenario:', '## Cenário:')
    .replace('**Preconditions**', '**Pré-condições**').replace('**Steps**', '**Passo a passo**')
    .replace('**Expected result**', '**Resultado esperado**').replace('## Troubleshooting', '## Solução de problemas')
    .replace('An invoice is the bill', 'Use the API key screen: the bill');
  const root = repo({
    'manual/pt-BR/invoices/issue.md': pt,
    'quipu.config.json': { docs: { manualLanguages: ['pt-BR'], manualAllowedTerms: ['API'] } },
  });
  assert.deepEqual(runCheck('manual-style', root), []);
});

test('manual coverage: a user feature without a section blocks; internal ones do not', () => {
  const root = repo({
    'product/features.json': [
      { id: 'invoices.issue', name: 'Issue an invoice', audience: 'user' },
      { id: 'invoices.export', name: 'Export invoices', audience: 'user' },
      { id: 'billing.reconcile', name: 'Nightly reconciliation', audience: 'internal' },
    ],
    'manual/en/invoices/issue.md': SECTION,
  });
  const out = runCheck('manual-coverage', root);
  assert.deepEqual(out.map((f) => [f.level, f.message.split(' has')[0]]), [['error', 'feature "invoices.export"']]);
});

test('manual coverage: a feature that already lacked a section before the change only warns', () => {
  const root = repo({ 'product/features.json': [{ id: 'old.feature', name: 'Old', audience: 'user' }] });
  const git = (...a) => execFileSync('git', a, { cwd: root, stdio: 'pipe' });
  git('init', '-q', '-b', 'main');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'add', '-A');
  git('-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-qm', 'base');
  mkdirSync(join(root, 'product'), { recursive: true });
  writeFileSync(join(root, 'product/features.json'), JSON.stringify([
    { id: 'old.feature', name: 'Old', audience: 'user' },
    { id: 'new.feature', name: 'New', audience: 'user' },
  ]));
  const out = runCheck('manual-coverage', root, { base: 'main' });
  assert.deepEqual(out.map((f) => f.level), ['warn', 'error']);
});
