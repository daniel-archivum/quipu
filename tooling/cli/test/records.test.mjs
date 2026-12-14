import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { newAdr, newRule } from '../src/records.mjs';
import { project } from './helpers.mjs';

const names = (root, list) => list.map((f) => relative(root, f).split('\\').join('/'));

test('ADRs are numbered after the highest existing one, and gaps are never reused', () => {
  const root = project();
  const dir = join(root, 'architecture/decisions');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, '0001-a.md'), '');
  writeFileSync(join(dir, '0004-b.md'), '');
  const [file] = newAdr(root, 'Use a queue for e-mails', { date: '2026-01-01' });
  assert.equal(names(root, [file])[0], 'architecture/decisions/0005-use-a-queue-for-e-mails.md');
  assert.match(readFileSync(file, 'utf8'), /^# ADR-0005: Use a queue for e-mails\n\n- Status: Proposed\n- Date: 2026-01-01/);
});

test('the ADR folder and language come from quipu.config.json', () => {
  const root = project({ adrDir: 'docs/adr', language: 'pt-BR' });
  const [file] = newAdr(root, 'Decisão de exemplo', { date: '2026-01-01' });
  assert.equal(names(root, [file])[0], 'docs/adr/0001-decisao-de-exemplo.md');
  assert.match(readFileSync(file, 'utf8'), /- Status: Proposto/);
});

test('business rules are numbered across domains and get a tagged scenario', () => {
  const root = project();
  newRule(root, 'billing', 'Invoices are never deleted', { date: '2026-01-01' });
  const [rule, feature] = newRule(root, 'orders', 'An order needs one item', { date: '2026-01-01' });
  assert.equal(names(root, [rule])[0], 'rules/orders/BR-002-an-order-needs-one-item.md');
  assert.match(readFileSync(feature, 'utf8'), /@BR-002\n {2}Scenario: An order needs one item/);
});

test('a second rule in a domain appends its scenario to the same feature file', () => {
  const root = project();
  newRule(root, 'billing', 'First', { lang: 'es', date: '2026-01-01' });
  const [, feature] = newRule(root, 'billing', 'Second', { lang: 'es', date: '2026-01-01' });
  const text = readFileSync(feature, 'utf8');
  assert.equal(text.match(/Característica:/g).length, 1);
  assert.match(text, /@BR-001[\s\S]*@BR-002\n {2}Escenario: Second/);
});

test('invalid input is refused', () => {
  const root = project();
  assert.throws(() => newAdr(root, '  '), /needs a title/);
  assert.throws(() => newRule(root, 'Billing', 'x'), /invalid domain/);
  assert.throws(() => newAdr(root, 'x', { lang: 'fr' }), /language must be one of/);
});
