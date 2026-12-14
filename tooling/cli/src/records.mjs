import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGUAGES, loadConfig, slug } from './project.mjs';

const DOCS = fileURLToPath(new URL('../templates/docs/', import.meta.url));

function template(lang, file) {
  if (!LANGUAGES.includes(lang)) throw new Error(`language must be one of: ${LANGUAGES.join(', ')}`);
  return readFileSync(join(DOCS, lang, file), 'utf8');
}

function fill(text, vars) {
  return text.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? vars[k] : m));
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

/** Next number after the highest one found by `pattern` in `files` (gaps are kept, never reused). */
function next(files, pattern) {
  const used = files.map((f) => Number(f.match(pattern)?.[1] ?? 0));
  return Math.max(0, ...used) + 1;
}

/** `quipu new adr "<title>"`: a numbered ADR in the configured folder. */
export function newAdr(root, title, { lang, date = today() } = {}) {
  if (!title?.trim()) throw new Error('an ADR needs a title');
  const config = loadConfig(root);
  const dir = join(root, config.adrDir);
  mkdirSync(dir, { recursive: true });
  const n = next(readdirSync(dir), /^(\d{4})-/);
  const id = String(n).padStart(4, '0');
  const file = join(dir, `${id}-${slug(title)}.md`);
  writeFileSync(file, fill(template(lang ?? config.language, 'adr.md'), { id, title: title.trim(), date }));
  return [file];
}

/**
 * `quipu new rule <domain> "<title>"`: a business rule `BR-nnn` (numbered across all domains,
 * so the id alone is unique) plus a scenario stub tagged with it in the domain's feature file.
 */
export function newRule(root, domain, title, { lang, date = today() } = {}) {
  if (!/^[a-z][a-z0-9-]*$/.test(domain ?? '')) throw new Error(`invalid domain "${domain}": lowercase letters, digits and hyphens`);
  if (!title?.trim()) throw new Error('a business rule needs a title');
  const config = loadConfig(root);
  const language = lang ?? config.language;
  const base = join(root, config.rulesDir);
  const existing = existsSync(base)
    ? readdirSync(base, { withFileTypes: true }).filter((d) => d.isDirectory())
      .flatMap((d) => readdirSync(join(base, d.name)))
    : [];
  const id = `BR-${String(next(existing, /^BR-(\d+)-/)).padStart(3, '0')}`;
  const dir = join(base, domain);
  mkdirSync(dir, { recursive: true });
  const vars = { id, title: title.trim(), date, domain };
  const ruleFile = join(dir, `${id}-${slug(title)}.md`);
  writeFileSync(ruleFile, fill(template(language, 'rule.md'), vars));
  const feature = join(dir, 'behaviors.feature');
  const scenario = fill(template(language, 'scenario.feature'), vars);
  if (existsSync(feature)) {
    appendFileSync(feature, `\n${scenario.split('\n').filter((l) => !l.startsWith('# language') && !/^(Feature|Funcionalidade|Característica):/.test(l)).join('\n').trimStart()}`);
  } else {
    writeFileSync(feature, scenario);
  }
  return [ruleFile, feature];
}
