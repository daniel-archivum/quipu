import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { readJson } from './util.mjs';

export const DEFAULT_DOCS = {
  architectureDir: 'architecture',
  maps: { architecture: 'architecture/_meta/map.yaml', manual: 'manual/_meta/map.yaml' },
  manualDir: 'manual',
  manualLanguages: ['en'],
  manualAllowedTerms: [],
  featuresFile: 'product/features.json',
};

export const DEFAULT_CONFIG = {
  adrDir: 'architecture/decisions',
  rulesDir: 'rules',
  checks: {},
  workspaces: [],
  docs: DEFAULT_DOCS,
};

export const ADOPTION_LEVELS = [0, 1, 2, 3];
export const DEFAULT_BASELINE = '.quipu/baseline.json';

/**
 * Reads `quipu.config.json` at the repository root.
 *
 * A check can be downgraded from `error` to `warn` only with an ADR that justifies it:
 * `"checks": { "actions-pinned": { "level": "warn", "adr": "0007" } }`. A downgrade without an
 * existing ADR is itself an error, so the escape hatch always leaves a written reason.
 */
export function loadConfig(root) {
  const path = join(root, 'quipu.config.json');
  const user = existsSync(path) ? readJson(path) : {};
  const docs = { ...DEFAULT_DOCS, ...(user.docs ?? {}) };
  docs.maps = { ...DEFAULT_DOCS.maps, ...(user.docs?.maps ?? {}) };
  return { ...DEFAULT_CONFIG, ...user, checks: { ...(user.checks ?? {}) }, docs };
}

export function adrExists(root, config, id) {
  const dir = join(root, config.adrDir);
  if (!existsSync(dir)) return false;
  const padded = String(id).padStart(4, '0');
  return readdirSync(dir).some((f) => f.startsWith(`${padded}-`) || f.startsWith(`ADR-${padded}`));
}

/** Returns the level a check runs at, plus an error if a downgrade has no ADR behind it. */
export function checkLevel(root, config, name) {
  const entry = config.checks[name];
  if (!entry || entry.level === undefined || entry.level === 'error') return { level: 'error' };
  if (entry.level !== 'warn') {
    return { level: 'error', problem: `unknown level "${entry.level}" for check "${name}"` };
  }
  if (!entry.adr || !adrExists(root, config, entry.adr)) {
    return {
      level: 'error',
      problem: `check "${name}" is downgraded to warn without an existing ADR (set "adr" to an ADR number in ${config.adrDir})`,
    };
  }
  return { level: 'warn' };
}

/**
 * The adoption level of a repository that adopted Quipu after its code existed
 * (`"adoption": { "level": 1, "adr": "0001" }`). Every level is a decision, so it needs an
 * existing ADR, like a downgraded check. Without `adoption` the repository was born with Quipu
 * and every check runs in full, with no baseline.
 */
export function adoptionOf(root, config) {
  const a = config.adoption;
  if (!a) return null;
  const baseline = a.baseline ?? DEFAULT_BASELINE;
  if (!ADOPTION_LEVELS.includes(a.level)) {
    return { level: 3, baseline, problem: `adoption level must be one of ${ADOPTION_LEVELS.join(', ')}` };
  }
  if (!a.adr || !adrExists(root, config, a.adr)) {
    return { level: 3, baseline, problem: `adoption level ${a.level} has no existing ADR (set "adoption.adr" to an ADR number in ${config.adrDir})` };
  }
  return { level: a.level, baseline };
}
