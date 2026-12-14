import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { adrExists, checkLevel, loadConfig } from './config.mjs';
import { listWorkspaces } from './workspaces.mjs';
import { checkTaskContract } from './task-contract.mjs';
import { checkBoundaries } from './boundaries.mjs';
import { checkComposePorts } from './compose-ports.mjs';
import { checkPublicEnv } from './public-env.mjs';
import { scanSecrets } from './secrets.mjs';
import { checkActionsPinned } from './actions-pinned.mjs';
import { checkDocsDrift, checkMapIntegrity, checkWorkspaceCoverage, changedFiles, loadMap, parseJustifications, repoFiles, driftMarkdown } from './docs-map.mjs';
import { checkDocRefs } from './doc-refs.mjs';
import { checkManualCoverage, checkManualStyle } from './manual.mjs';
import { finding } from './util.mjs';
import { readFileSync } from 'node:fs';

/** What `quipu-check all` runs. dist-secrets needs a build, docs-drift and manual-coverage need a base. */
export const CHECKS = ['task-contract', 'boundaries', 'compose-ports', 'public-env', 'secrets', 'actions-pinned', 'docs-map', 'doc-refs', 'manual-style'];

/** Reads the pull request description from the GitHub event file, when there is one. */
function prBody(eventPath) {
  if (!eventPath) return '';
  try {
    return JSON.parse(readFileSync(eventPath, 'utf8')).pull_request?.body ?? '';
  } catch {
    return '';
  }
}

/** Runs one check against the repository at `root`, applying the configured level. */
export function runCheck(name, root, options = {}) {
  root = resolve(root);
  const config = loadConfig(root);
  const { level, problem } = checkLevel(root, config, name);
  const results = [];
  if (problem) results.push(finding('config', 'quipu.config.json', problem));
  const workspaces = () => listWorkspaces(root);
  let found;
  switch (name) {
    case 'task-contract': found = checkTaskContract(workspaces()); break;
    case 'boundaries': found = checkBoundaries(root, workspaces()); break;
    case 'compose-ports': found = checkComposePorts(root, { adrExists: (id) => adrExists(root, config, id) }); break;
    case 'public-env': found = checkPublicEnv(root, workspaces()); break;
    case 'secrets': found = scanSecrets(root, resolve(root, options.path ?? '.')); break;
    case 'dist-secrets': {
      const dirs = options.path
        ? [resolve(root, options.path)]
        : workspaces().filter((w) => w.kind === 'app').map((w) => join(w.dir, 'dist')).filter(existsSync);
      found = dirs.flatMap((d) => scanSecrets(root, d, { check: 'dist-secrets', all: true }));
      break;
    }
    case 'actions-pinned': found = checkActionsPinned(root); break;
    case 'docs-map': {
      found = [];
      const files = repoFiles(root);
      for (const [label, mapPath] of Object.entries(config.docs.maps)) {
        const sections = loadMap(root, mapPath);
        if (!sections) continue;
        found.push(...checkMapIntegrity(root, mapPath, sections, files));
        if (label === 'architecture') found.push(...checkWorkspaceCoverage(mapPath, sections, workspaces()));
      }
      break;
    }
    case 'doc-refs': found = checkDocRefs(root, config.docs.architectureDir); break;
    case 'manual-style': found = checkManualStyle(root, config.docs.manualDir, config.docs.manualLanguages, config.docs.manualAllowedTerms); break;
    case 'manual-coverage': found = checkManualCoverage(root, {
      featuresFile: config.docs.featuresFile, manualDir: config.docs.manualDir,
      languages: config.docs.manualLanguages, base: options.base,
    }); break;
    case 'docs-drift': {
      // Needs a base to diff against: run it in CI on pull requests, or locally with --base.
      found = [];
      options.summaries = [];
      const changed = options.files ?? changedFiles(root, options.base ?? 'origin/main');
      const justifications = parseJustifications(options.body ?? prBody(options.event));
      for (const [label, mapPath] of Object.entries(config.docs.maps)) {
        if (options.map && options.map !== label) continue;
        const sections = loadMap(root, mapPath);
        if (!sections) continue;
        const result = checkDocsDrift(mapPath, sections, changed, justifications, label);
        found.push(...result.findings);
        options.summaries.push({ label, markdown: driftMarkdown(label, result, mapPath) });
      }
      break;
    }
    default: throw new Error(`unknown check "${name}"`);
  }
  return results.concat(found.map((f) => ({ ...f, level: level === 'warn' ? 'warn' : f.level })));
}
