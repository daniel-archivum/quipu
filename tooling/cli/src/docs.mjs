import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig, slug, LANGUAGES } from './project.mjs';

const DOCS = fileURLToPath(new URL('../templates/docs/', import.meta.url));

export const DOC_DEFAULTS = {
  architectureDir: 'architecture',
  maps: { architecture: 'architecture/_meta/map.yaml', manual: 'manual/_meta/map.yaml' },
  manualDir: 'manual',
  manualLanguages: ['en'],
  featuresFile: 'product/features.json',
};

export function docsConfig(root) {
  const config = loadConfig(root);
  const docs = { ...DOC_DEFAULTS, ...(config.docs ?? {}) };
  docs.maps = { ...DOC_DEFAULTS.maps, ...(config.docs?.maps ?? {}) };
  return { language: config.language, ...docs };
}

const HEADER = (what) => `# Docs map: each ${what} document and the code it describes.
# Checked by quipu-check docs-map (integrity) and docs-drift (on every pull request).
# Only "- doc:" and "sources: [..]" lines are allowed.
version: 1
sections:
`;

/** Adds `doc -> sources` to a docs map, creating the map when it does not exist. */
export function addToMap(root, mapPath, doc, sources) {
  const file = join(root, mapPath);
  if (!existsSync(file)) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, HEADER(mapPath.startsWith('manual') ? 'manual' : 'architecture'));
  }
  if (readFileSync(file, 'utf8').includes(`- doc: ${doc}\n`)) return file;
  appendFileSync(file, `  - doc: ${doc}\n    sources: [${sources.join(', ')}]\n`);
  return file;
}

function fill(text, vars) {
  return text.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
}

/** The architecture document a new service or app is born with, already in the map. */
export function architectureStub(root, { name, kind, folder }) {
  const docs = docsConfig(root);
  const lang = LANGUAGES.includes(docs.language) ? docs.language : 'en';
  const doc = `${docs.architectureDir}/${folder}/${name}.md`;
  const file = join(root, doc);
  if (existsSync(file)) return [];
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, fill(readFileSync(join(DOCS, lang, 'architecture-workspace.md'), 'utf8'), { name, kind }));
  return [file, addToMap(root, docs.maps.architecture, doc, [`${folder}/${name}/**`])];
}

/**
 * `quipu new feature <area.name> "<title>" [--audience user|internal] [--sources a/**,b/**]`
 * Registers the feature and, when users see it, creates its manual section in every manual
 * language and maps each section to the code it describes.
 */
export function newFeature(root, id, title, { audience = 'user', sources = [] } = {}) {
  if (!/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/.test(id ?? '')) {
    throw new Error(`invalid feature id "${id}": use area.name, lowercase (for example invoices.issue)`);
  }
  if (!title?.trim()) throw new Error('a feature needs a title');
  if (!['user', 'internal'].includes(audience)) throw new Error('--audience must be user or internal');
  const docs = docsConfig(root);
  const featuresPath = join(root, docs.featuresFile);
  const list = existsSync(featuresPath) ? JSON.parse(readFileSync(featuresPath, 'utf8')) : [];
  if (list.some((f) => f.id === id)) throw new Error(`feature "${id}" already exists`);
  list.push({ id, name: title.trim(), audience });
  mkdirSync(dirname(featuresPath), { recursive: true });
  writeFileSync(featuresPath, `${JSON.stringify(list, null, 2)}\n`);
  const written = [featuresPath];
  if (audience !== 'user') return written;
  const [area, ...rest] = id.split('.');
  for (const lang of docs.manualLanguages) {
    if (!LANGUAGES.includes(lang)) throw new Error(`no manual template for language "${lang}"`);
    const doc = `${docs.manualDir}/${lang}/${area}/${slug(rest.join('-'))}.md`;
    const file = join(root, doc);
    if (existsSync(file)) throw new Error(`${doc} already exists`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, fill(readFileSync(join(DOCS, lang, 'manual-section.md'), 'utf8'), { id, title: title.trim() }));
    written.push(file, addToMap(root, docs.maps.manual, doc, sources));
  }
  return [...new Set(written)];
}
