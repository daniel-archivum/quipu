import { readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { finding, rel, walk } from './util.mjs';

/**
 * Patterns for credentials that must never be in the repository or in a frontend bundle.
 * This is a fast, dependency-free first line (pre-commit and every workspace's `security`
 * task). CI also runs gitleaks, which knows many more formats.
 */
export const PATTERNS = [
  { id: 'private-key', re: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP |ENCRYPTED )?PRIVATE KEY(?: BLOCK)?-----/ },
  { id: 'aws-access-key-id', re: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/ },
  { id: 'github-token', re: /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{60,})\b/ },
  { id: 'slack-token', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/ },
  { id: 'stripe-secret-key', re: /\b(?:sk|rk)_live_[A-Za-z0-9]{16,}\b/ },
  { id: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{35}\b/ },
  { id: 'llm-api-key', re: /\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{32,}\b/ },
  { id: 'connection-string-with-password', re: /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|redis|amqps?):\/\/[^\s:/@'"]+:[^\s@'"]{3,}@[^\s'"]+/ },
];

const JWT = /\beyJ[A-Za-z0-9_-]{8,}\.(eyJ[A-Za-z0-9_-]{8,})\.[A-Za-z0-9_-]{8,}\b/g;
const PRIVILEGED_ROLES = new Set(['service_role', 'admin', 'supabase_admin', 'postgres']);
const PLACEHOLDER_PASSWORD = /^(?:\$\{[^}]+\}|<[^>]+>|\*+|x+|password|changeme|secret|example)$/i;
const MAX_BYTES = 2 * 1024 * 1024;

/** A JWT whose payload grants a privileged role (for example a Supabase service-role key). */
function privilegedJwt(line) {
  for (const m of line.matchAll(JWT)) {
    try {
      const payload = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'));
      if (PRIVILEGED_ROLES.has(payload.role)) return payload.role;
    } catch {
      // not a JWT after all
    }
  }
  return null;
}

export function scanText(text) {
  const hits = [];
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    if (/quipu:\s*allow-secret/.test(line)) return;
    for (const { id, re } of PATTERNS) {
      const m = line.match(re);
      if (!m) continue;
      if (id === 'connection-string-with-password') {
        const password = m[0].replace(/^[^:]+:\/\/[^:]+:/, '').replace(/@.*$/, '');
        if (PLACEHOLDER_PASSWORD.test(password)) continue;
      }
      hits.push({ id, line: index + 1 });
    }
    const role = privilegedJwt(line);
    if (role) hits.push({ id: `jwt-with-role-${role}`, line: index + 1 });
  });
  return hits;
}

function looksBinary(buffer) {
  return buffer.subarray(0, 8000).includes(0);
}

function trackedFiles(dir) {
  try {
    const out = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: dir, encoding: 'utf8' });
    return out.split('\0').filter(Boolean).map((f) => join(dir, f));
  } catch {
    return null;
  }
}

/**
 * Scans `dir` for secrets. Inside a git repository it scans what git would commit (tracked
 * and untracked-but-not-ignored files); elsewhere it walks the folder. `all: true` walks
 * everything, which is what a build output (`dist/`) needs. A line can opt out with
 * `quipu: allow-secret`, which leaves the exception visible in review.
 */
export function scanSecrets(root, dir, { check = 'secrets', all = false } = {}) {
  const files = (!all && trackedFiles(dir)) || walk(dir, { ignore: all ? new Set() : undefined });
  const out = [];
  for (const file of files) {
    let buffer;
    try {
      if (statSync(file).size > MAX_BYTES) continue;
      buffer = readFileSync(file);
    } catch {
      continue;
    }
    if (looksBinary(buffer)) continue;
    for (const hit of scanText(buffer.toString('utf8'))) {
      out.push(finding(check, rel(root, file), `possible secret (${hit.id})`, { line: hit.line }));
    }
  }
  return out;
}
