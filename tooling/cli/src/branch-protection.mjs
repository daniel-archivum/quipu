import { spawnSync } from 'node:child_process';

/** Job names of the quality-gate workflow (templates/project/.github/workflows/quality-gate.yml). */
export const REQUIRED_CHECKS = ['Checks', 'Tests (affected)', 'Protected tests', 'Secret scan', 'Docs'];

/**
 * Branch protection for the default branch (principles §3): required checks, one review,
 * stale reviews dismissed, conversations resolved, no force push, admins included. A gate that
 * is not required only reports, and a report is ignored under deadline pressure.
 */
export function protectionPayload({ checks = REQUIRED_CHECKS, reviews = 1 } = {}) {
  return {
    required_status_checks: { strict: true, contexts: checks },
    enforce_admins: true,
    required_pull_request_reviews: {
      required_approving_review_count: reviews,
      dismiss_stale_reviews: true,
    },
    restrictions: null,
    required_conversation_resolution: true,
    allow_force_pushes: false,
    allow_deletions: false,
  };
}

/** Prints the `gh` call, or runs it with `apply: true`. Never runs without being asked. */
export function branchProtection(repo, { branch = 'main', apply = false, ...opts } = {}) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo ?? '')) throw new Error('--repo must be owner/name');
  const payload = JSON.stringify(protectionPayload(opts));
  const args = ['api', '-X', 'PUT', `repos/${repo}/branches/${branch}/protection`, '--input', '-'];
  if (!apply) {
    return { printed: `gh ${args.join(' ')} <<'JSON'\n${JSON.stringify(protectionPayload(opts), null, 2)}\nJSON` };
  }
  const r = spawnSync('gh', args, { input: payload, encoding: 'utf8' });
  if (r.status !== 0) throw new Error(`gh failed: ${r.stderr || r.error?.message}`);
  return { applied: true };
}
