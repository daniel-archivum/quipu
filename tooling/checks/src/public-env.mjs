import { existsSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { finding, readJson, rel, walk } from './util.mjs';

export const PUBLIC_PREFIXES = ['VITE_', 'NEXT_PUBLIC_', 'PUBLIC_', 'REACT_APP_', 'EXPO_PUBLIC_', 'NUXT_PUBLIC_', 'GATSBY_'];
const NAME = new RegExp(`\\b((?:${PUBLIC_PREFIXES.join('|')})[A-Z0-9_]+)\\b`, 'g');
const SECRET_LOOKING = /SECRET|PRIVATE|SERVICE_ROLE|PASSWORD|PASSWD|CREDENTIAL/;
const SOURCE = /\.(mjs|cjs|js|jsx|ts|tsx|mts|vue|svelte|astro|html)$/;
const ALLOWLIST = 'public-env.json';

/**
 * No secret in the frontend (principles §6.3), second layer. Every variable an app exposes
 * to the browser through a public prefix (`VITE_`, `NEXT_PUBLIC_`…) must be listed in the
 * app's `public-env.json` with the reason it is safe to be public. A listed name that looks
 * like a secret fails even when listed.
 */
export function checkPublicEnv(root, workspaces) {
  const out = [];
  for (const ws of workspaces.filter((w) => w.kind === 'app')) {
    const allowPath = join(ws.dir, ALLOWLIST);
    const where = `${ws.path}/${ALLOWLIST}`;
    let allowed = new Map();
    if (existsSync(allowPath)) {
      const list = readJson(allowPath);
      if (!Array.isArray(list)) {
        out.push(finding('public-env', where, 'must be an array of { "name", "reason" }'));
        continue;
      }
      for (const entry of list) {
        if (!entry?.name || !entry?.reason) {
          out.push(finding('public-env', where, 'every entry needs "name" and "reason"'));
          continue;
        }
        if (SECRET_LOOKING.test(entry.name)) {
          out.push(finding('public-env', where, `"${entry.name}" looks like a secret; secrets never go to the frontend`));
        }
        allowed.set(entry.name, entry.reason);
      }
    }
    const files = walk(ws.dir).filter((f) => SOURCE.test(f) || /^\.env(\..+)?$/.test(basename(f)));
    for (const file of files) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        for (const m of line.matchAll(NAME)) {
          if (!allowed.has(m[1])) {
            out.push(finding('public-env', rel(root, file),
              `"${m[1]}" reaches the browser but is not in ${ALLOWLIST}`, { line: i + 1 }));
          }
        }
      });
    }
  }
  return out;
}
