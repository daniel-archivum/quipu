import { readFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { finding, rel, walk } from './util.mjs';

const SOURCE = /\.(mjs|cjs|js|jsx|ts|tsx|mts|cts)$/;
const RELATIVE_IMPORT = /(?:import\s[^'"]*?from\s*|import\s*\(\s*|require\s*\(\s*|export\s[^'"]*?from\s*|import\s*)['"](\.{1,2}\/[^'"]+)['"]/g;

function depsOf(manifest) {
  return {
    ...manifest.dependencies,
    ...manifest.devDependencies,
    ...manifest.peerDependencies,
    ...manifest.optionalDependencies,
  };
}

function lineOf(text, index) {
  return text.slice(0, index).split('\n').length;
}

/**
 * Service boundaries (principles §5):
 *  1. a service does not depend on another service's package;
 *  2. a service does not reach into another workspace's files through a relative import;
 *  3. no dependency cycle between workspaces.
 * Shared code belongs in `packages/`, and services talk through contracts.
 */
export function checkBoundaries(root, workspaces) {
  const out = [];
  const byName = new Map(workspaces.map((w) => [w.name, w]));
  const services = new Set(workspaces.filter((w) => w.kind === 'service').map((w) => w.name));

  for (const ws of workspaces) {
    if (ws.kind !== 'service') continue;
    for (const dep of Object.keys(depsOf(ws.manifest))) {
      if (services.has(dep) && dep !== ws.name) {
        out.push(finding('boundaries', ws.source ?? `${ws.path}/package.json`,
          `service depends on service "${dep}"; move shared code to packages/ and talk through a contract`));
      }
    }
    for (const file of walk(ws.dir).filter((f) => SOURCE.test(f))) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(RELATIVE_IMPORT)) {
        const target = resolve(dirname(file), match[1]);
        if (target !== ws.dir && !target.startsWith(ws.dir + sep)) {
          out.push(finding('boundaries', rel(root, file),
            `relative import "${match[1]}" leaves the workspace; import a package from packages/ instead`,
            { line: lineOf(text, match.index) }));
        }
      }
    }
  }

  // Cycle detection over workspace-to-workspace dependencies.
  const graph = new Map(workspaces.map((w) => [w.name, Object.keys(depsOf(w.manifest)).filter((d) => byName.has(d))]));
  const state = new Map();
  const reported = new Set();
  const visit = (name, stack) => {
    state.set(name, 'visiting');
    for (const next of graph.get(name) ?? []) {
      if (state.get(next) === 'visiting') {
        const cycle = [...stack.slice(stack.indexOf(next)), next];
        const key = [...cycle].sort().join('>');
        if (!reported.has(key)) {
          reported.add(key);
          out.push(finding('boundaries', byName.get(name).source ?? `${byName.get(name).path}/package.json`, `dependency cycle: ${cycle.join(' -> ')}`));
        }
      } else if (!state.has(next)) {
        visit(next, [...stack, next]);
      }
    }
    state.set(name, 'done');
  };
  for (const name of graph.keys()) if (!state.has(name)) visit(name, [name]);
  return out;
}
