import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runCheck } from '@quipu/checks';
import { addCi } from '../src/ci.mjs';
import { protectionPayload, REQUIRED_CHECKS } from '../src/branch-protection.mjs';
import { project } from './helpers.mjs';

const fakeSha = (repo, tag) => (repo + tag).split('').reduce((h, c) => ((h * 31 + c.charCodeAt(0)) >>> 0), 7).toString(16).padStart(8, '0').repeat(5);

test('add ci writes pinned workflows that pass the actions-pinned check', () => {
  const root = project();
  addCi(root, fakeSha);
  const gate = readFileSync(join(root, '.github/workflows/quality-gate.yml'), 'utf8');
  assert.match(gate, /uses: actions\/checkout@[0-9a-f]{40} # v4/);
  assert.deepEqual(runCheck('actions-pinned', root), []);
});

test('add ci fails loudly when an action cannot be pinned', () => {
  const root = project();
  assert.throws(() => addCi(root, () => null), /could not pin/);
});

test('the required checks are exactly the job names of the quality gate', () => {
  const root = project();
  addCi(root, fakeSha);
  const gate = readFileSync(join(root, '.github/workflows/quality-gate.yml'), 'utf8');
  const jobNames = [...gate.matchAll(/^ {4}name: (.+)$/gm)].map((m) => m[1]);
  assert.deepEqual(jobNames, REQUIRED_CHECKS);
});

test('branch protection requires checks and a review, and forbids force pushes', () => {
  const p = protectionPayload();
  assert.equal(p.required_status_checks.strict, true);
  assert.equal(p.required_pull_request_reviews.required_approving_review_count, 1);
  assert.equal(p.enforce_admins, true);
  assert.equal(p.allow_force_pushes, false);
});
