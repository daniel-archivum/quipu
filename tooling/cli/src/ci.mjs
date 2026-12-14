import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from './render.mjs';

const PROJECT = fileURLToPath(new URL('../templates/project/', import.meta.url));
const USES = /^(\s*-?\s*uses:\s*)([\w.-]+\/[\w./-]+)@([\w.-]+)(\s*#.*)?$/;

/** Resolves a tag of a public GitHub repository to its commit hash with `git ls-remote`. */
export function lsRemote(repo, tag) {
  const r = spawnSync('git', ['ls-remote', `https://github.com/${repo}`, `refs/tags/${tag}`, `refs/tags/${tag}^{}`], { encoding: 'utf8' });
  if (r.status !== 0) return null;
  const lines = r.stdout.trim().split('\n').filter(Boolean);
  const peeled = lines.find((l) => l.endsWith('^{}')) ?? lines[0];
  return peeled?.split(/\s+/)[0] ?? null;
}

/**
 * Rewrites `uses: owner/repo@tag` to `uses: owner/repo@<commit> # tag` in every workflow,
 * because a tag can be moved to malicious code and a commit hash cannot. Already pinned
 * references are left alone. Returns the references it could not resolve.
 */
export function pinActions(root, resolve = lsRemote, { only } = {}) {
  const dir = join(root, '.github', 'workflows');
  if (!existsSync(dir)) return { pinned: 0, unresolved: [] };
  const cache = new Map();
  let pinned = 0;
  const unresolved = [];
  // `only`: pin just these workflow file names (adoption never rewrites the project's own workflows).
  for (const name of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f) && (!only || only.includes(f)))) {
    const file = join(dir, name);
    const lines = readFileSync(file, 'utf8').split('\n').map((line) => {
      const m = line.match(USES);
      if (!m || /^[0-9a-f]{40}$/.test(m[3])) return line;
      const action = m[2];
      const repo = action.split('/').slice(0, 2).join('/');
      const key = `${repo}@${m[3]}`;
      if (!cache.has(key)) cache.set(key, resolve(repo, m[3]));
      const sha = cache.get(key);
      if (!sha) {
        unresolved.push(`${name}: ${action}@${m[3]}`);
        return line;
      }
      pinned++;
      return `${m[1]}${action}@${sha} # ${m[3]}`;
    });
    writeFileSync(file, lines.join('\n'));
  }
  return { pinned, unresolved };
}

const PROJECT_DOCS = fileURLToPath(new URL('../templates/project-docs/', import.meta.url));

/**
 * `quipu add docs [--lang en|pt-BR|es]`: the architecture and manual folders with their guides,
 * empty maps and the features file, so the Docs check has something to read from day one.
 */
export function addDocs(root, lang = 'en') {
  if (!['en', 'pt-BR', 'es'].includes(lang)) throw new Error('--lang must be en, pt-BR or es');
  const files = render(join(PROJECT_DOCS, lang), root, {});
  const features = join(root, 'product', 'features.json');
  if (!existsSync(features)) {
    mkdirSync(dirname(features), { recursive: true });
    writeFileSync(features, '[]\n');
    files.push(features);
  }
  for (const [what, map] of [['architecture', 'architecture/_meta/map.yaml'], ['manual', 'manual/_meta/map.yaml']]) {
    const file = join(root, map);
    if (existsSync(file)) continue;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `# Docs map: each ${what} document and the code it describes.\n# Checked by quipu-check docs-map and docs-drift. Only "- doc:" and "sources: [..]" lines.\nversion: 1\nsections:\n`);
    files.push(file);
  }
  return files;
}

/** `quipu add ci`: the quality gate, an OIDC deploy template and the git hooks, pinned. */
export function addCi(root, resolve = lsRemote) {
  const files = render(PROJECT, root, {});
  const { unresolved } = pinActions(root, resolve);
  if (unresolved.length) {
    throw new Error(`created the workflows but could not pin: ${unresolved.join(', ')}. Run "quipu pin-actions" when GitHub is reachable.`);
  }
  return files;
}
