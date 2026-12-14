import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { basename, join, posix } from 'node:path';
import { globToRegExp } from '../../../checks/src/docs-map.mjs';
import { isTestFile } from '../../../checks/src/task-contract.mjs';
import { rel, walk } from '../../../checks/src/util.mjs';

/**
 * Deterministic detection for `quipu adopt`: reads the repository, changes nothing, uses no
 * model and no network. Every fact carries its evidence (the file it came from) and a
 * confidence: `detected` when the file states it, `inferred` when Quipu deduced it. Only
 * detected facts become configuration on their own; inferred ones become questions.
 */

const MANIFESTS = {
  'package.json': 'node', 'pyproject.toml': 'python', 'requirements.txt': 'python', 'setup.py': 'python',
  'go.mod': 'go', 'Cargo.toml': 'rust', 'pom.xml': 'java', 'build.gradle': 'java', 'build.gradle.kts': 'java',
  'Gemfile': 'ruby', 'composer.json': 'php',
};
const LOCKFILES = {
  'package-lock.json': 'npm', 'pnpm-lock.yaml': 'pnpm', 'yarn.lock': 'yarn', 'bun.lockb': 'bun', 'bun.lock': 'bun',
  'poetry.lock': 'poetry', 'uv.lock': 'uv', 'Pipfile.lock': 'pipenv', 'go.sum': 'go modules', 'Cargo.lock': 'cargo',
  'Gemfile.lock': 'bundler', 'composer.lock': 'composer',
};
const EXTENSIONS = {
  '.ts': 'TypeScript', '.tsx': 'TypeScript', '.mts': 'TypeScript', '.js': 'JavaScript', '.jsx': 'JavaScript',
  '.mjs': 'JavaScript', '.cjs': 'JavaScript', '.py': 'Python', '.go': 'Go', '.rs': 'Rust', '.java': 'Java',
  '.kt': 'Kotlin', '.rb': 'Ruby', '.php': 'PHP', '.cs': 'C#', '.tf': 'HCL', '.sql': 'SQL', '.vue': 'Vue',
  '.svelte': 'Svelte',
};
const APP_CONFIG = /^(vite|next|nuxt|svelte|astro|remix|gatsby)\.config\.(js|mjs|cjs|ts|mts)$|^angular\.json$/;
const SKIP_SEGMENTS = new Set(['test', 'tests', '__tests__', 'fixtures', 'testdata', 'examples', 'example', 'node_modules', 'vendor', 'third_party', '.quipu']);
const PACKAGE_DIRS = new Set(['packages', 'libs', 'lib', 'shared', 'common']);
const API_DEPS = ['express', 'fastify', 'koa', 'hono', '@nestjs/core', '@hapi/hapi', 'fastapi', 'flask', 'django', 'starlette', 'aiohttp', 'gin-gonic/gin', 'labstack/echo', 'actix-web', 'axum', 'spring-boot-starter-web', 'rails', 'sinatra', 'laravel/framework'];
const WORKER_DEPS = ['bullmq', 'bull', 'bee-queue', 'agenda', 'kafkajs', 'amqplib', 'celery', 'rq', 'dramatiq', 'arq', 'sidekiq'];
const AGENT_FILES = ['AGENTS.md', 'CLAUDE.md', 'GEMINI.md', '.github/copilot-instructions.md', '.cursorrules', '.windsurfrules'];
const ADR_DIRS = ['doc/adr', 'docs/adr', 'docs/adrs', 'docs/decisions', 'docs/architecture/decisions', 'architecture/decisions', 'adr', 'decisions'];

const fact = (value, evidence, confidence = 'detected') => ({ value, evidence, confidence });

/** Patterns of `.quipuignore`, gitignore-like: `dir/`, `*.ext`, `path/**`, `# comment`. */
export function parseIgnore(text) {
  return text.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).map((p) => {
    let glob = p.replace(/^\//, '');
    if (glob.endsWith('/')) glob += '**';
    if (!glob.includes('/')) glob = `**/${glob}`;
    const re = globToRegExp(glob);
    const under = globToRegExp(`${glob}/**`);
    return (path) => re.test(path) || under.test(path);
  });
}

/** Files git would commit (respects .gitignore), minus `.quipuignore` and Quipu's own folder. */
export function listFiles(root) {
  let files;
  try {
    files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\n').filter(Boolean);
  } catch {
    files = walk(root).map((f) => rel(root, f));
  }
  const ignorePath = join(root, '.quipuignore');
  const ignore = existsSync(ignorePath) ? parseIgnore(readFileSync(ignorePath, 'utf8')) : [];
  return files.filter((f) => !f.startsWith('.quipu/') && existsSync(join(root, f)) && !ignore.some((m) => m(f))).sort();
}

const read = (root, path) => {
  try {
    return readFileSync(join(root, path), 'utf8');
  } catch {
    return '';
  }
};
const segments = (path) => path.split('/');
const inside = (path, dir) => dir === '.' || path === dir || path.startsWith(`${dir}/`);

function dependencyText(root, dir, files) {
  return files.filter((f) => posix.dirname(f) === dir && /^(package\.json|pyproject\.toml|requirements.*\.txt|go\.mod|Cargo\.toml|pom\.xml|build\.gradle(\.kts)?|Gemfile|composer\.json)$/.test(basename(f)))
    .map((f) => read(root, f)).join('\n');
}

function mentions(text, dep) {
  const escaped = dep.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
  return new RegExp(`(^|["'\\s/=])${escaped}(["'\\s=<>~^\\[:@,]|$)`, 'mi').test(text);
}

function composeBuildContexts(root, files) {
  const out = new Map();
  for (const f of files.filter((x) => /^(docker-)?compose(\.[\w-]+)?\.ya?ml$/.test(basename(x)))) {
    const base = posix.dirname(f);
    for (const m of read(root, f).matchAll(/^\s*(?:build:\s*|context:\s*)(['"]?)([^'"\s#{]+)\1\s*$/gm)) {
      const target = posix.normalize(posix.join(base, m[2])).replace(/\/$/, '') || '.';
      out.set(target, f);
    }
  }
  return out;
}

function kindOf(unit, files, root, contexts) {
  const own = files.filter((f) => posix.dirname(f) === unit.path || (unit.path === '.' && !f.includes('/')));
  const appConfig = own.find((f) => APP_CONFIG.test(basename(f)));
  if (appConfig) return fact('app', appConfig);
  const docker = own.find((f) => /^Dockerfile(\..+)?$|\.Dockerfile$/.test(basename(f)));
  if (docker) return fact('service', docker);
  if (contexts.has(unit.path)) return fact('service', contexts.get(unit.path));
  if (unit.language === 'hcl') return fact('infra', unit.manifest);
  if (PACKAGE_DIRS.has(segments(unit.path)[0])) return fact('package', unit.path, 'inferred');
  const index = own.find((f) => basename(f) === 'index.html');
  if (index && unit.language === 'node') return fact('app', index, 'inferred');
  return null;
}

function typeOf(deps, manifest) {
  if (API_DEPS.some((d) => mentions(deps, d))) return fact('api', manifest, 'inferred');
  if (WORKER_DEPS.some((d) => mentions(deps, d))) return fact('worker', manifest, 'inferred');
  return null;
}

/** Task commands Quipu can state from the files alone: built-in toolchains and declared tools. */
function tasksOf(root, unit, deps) {
  const tasks = {};
  if (unit.language === 'node') {
    const pkg = JSON.parse(read(root, unit.manifest) || '{}');
    const scripts = Object.keys(pkg.scripts ?? {});
    return { tasks, scripts };
  }
  if (unit.language === 'python') {
    const pyproject = read(root, join(unit.path, 'pyproject.toml'));
    if (/^\[tool\.ruff/m.test(pyproject) || mentions(deps, 'ruff')) tasks.lint = 'ruff check .';
    if (/^\[tool\.mypy\]/m.test(pyproject) || mentions(deps, 'mypy')) tasks.typecheck = 'mypy .';
    if (/^\[tool\.pytest/m.test(pyproject) || mentions(deps, 'pytest')) tasks.test = 'pytest';
    if (mentions(deps, 'pip-audit')) tasks.security = 'pip-audit';
  } else if (unit.language === 'go') {
    tasks.lint = 'go vet ./...';
    tasks.test = 'go test ./...';
  } else if (unit.language === 'rust') {
    tasks.lint = 'cargo clippy -- -D warnings';
    tasks.test = 'cargo test';
  } else if (unit.language === 'hcl') {
    tasks.lint = 'tofu fmt -check -recursive';
  }
  return { tasks, scripts: [] };
}

/**
 * The units of code of the repository: folders with a manifest (package.json, pyproject.toml,
 * go.mod…) and folders with OpenTofu/Terraform code. The root counts only when it is the only
 * unit; otherwise it is the repository's own tooling (a workspace root, for example).
 */
function findUnits(root, files) {
  const manifests = new Map();
  for (const f of files) {
    const name = basename(f);
    const dir = posix.dirname(f);
    if (segments(dir).some((s) => SKIP_SEGMENTS.has(s))) continue;
    if (MANIFESTS[name] && !manifests.has(dir)) manifests.set(dir, { manifest: f, language: MANIFESTS[name] });
  }
  for (const f of files.filter((x) => x.endsWith('.tf'))) {
    const dir = posix.dirname(f);
    if (segments(dir).some((s) => SKIP_SEGMENTS.has(s) || s === 'modules')) continue;
    if (!manifests.has(dir)) manifests.set(dir, { manifest: f, language: 'hcl' });
  }
  const dirs = [...manifests.keys()].filter((d) => d !== '.').sort();
  // Keep the outermost folder: a manifest inside another unit belongs to it.
  const outer = dirs.filter((d) => !dirs.some((o) => o !== d && inside(d, o)));
  // The root is a unit too when it is the only one, or when it is itself an app or a service
  // (a single-page app at the root of a monorepo, for example).
  const rootIsCode = manifests.has('.') && files.some((f) => !f.includes('/') && (APP_CONFIG.test(f) || /^Dockerfile$/.test(f)));
  const chosen = [...(manifests.has('.') && (rootIsCode || !outer.length) ? ['.'] : []), ...outer];
  return chosen.map((path) => ({ path, ...manifests.get(path) }));
}

/** Reads the repository and returns what Quipu can say about it, each fact with its evidence. */
export function detect(root) {
  const files = listFiles(root);
  const contexts = composeBuildContexts(root, files);
  const languages = {};
  for (const f of files) {
    const ext = posix.extname(f);
    if (EXTENSIONS[ext]) languages[EXTENSIONS[ext]] = (languages[EXTENSIONS[ext]] ?? 0) + 1;
  }
  const rootPkg = files.includes('package.json') ? JSON.parse(read(root, 'package.json') || '{}') : null;
  const monorepo = [];
  if (files.includes('turbo.json')) monorepo.push(fact('Turborepo', 'turbo.json'));
  if (files.includes('nx.json')) monorepo.push(fact('Nx', 'nx.json'));
  if (files.includes('lerna.json')) monorepo.push(fact('Lerna', 'lerna.json'));
  if (files.includes('pnpm-workspace.yaml')) monorepo.push(fact('pnpm workspaces', 'pnpm-workspace.yaml'));
  if (rootPkg?.workspaces) monorepo.push(fact('npm workspaces', 'package.json'));

  const units = findUnits(root, files).map((u) => {
    const deps = dependencyText(root, u.path, files);
    const kind = kindOf(u, files, root, contexts);
    const type = kind?.value === 'service' ? typeOf(deps, u.manifest) : null;
    const { tasks, scripts } = tasksOf(root, u, deps);
    const tests = files.filter((f) => inside(f, u.path) && isTestFile(f)).length;
    return { path: u.path, language: u.language, manifest: u.manifest, kind, type, tasks, scripts, tests };
  });

  const adrs = [];
  for (const dir of ADR_DIRS) {
    const list = files.filter((f) => posix.dirname(f) === dir && f.endsWith('.md'));
    const numbered = list.filter((f) => /^\d{4}-/.test(basename(f)));
    const dated = list.filter((f) => /^\d{8}-/.test(basename(f)));
    if (numbered.length || dated.length) {
      adrs.push({ dir, count: numbered.length + dated.length, format: numbered.length >= dated.length ? 'numbered' : 'dated' });
    }
  }

  return {
    files: files.length,
    languages: Object.entries(languages).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })),
    packageManagers: files.filter((f) => !f.includes('/') && LOCKFILES[f]).map((f) => fact(LOCKFILES[f], f)),
    monorepo,
    units,
    ci: files.filter((f) => /^\.github\/workflows\/[^/]+\.ya?ml$/.test(f) || ['.gitlab-ci.yml', 'Jenkinsfile', 'bitbucket-pipelines.yml', 'azure-pipelines.yml'].includes(f) || f.startsWith('.circleci/')),
    github: files.some((f) => f.startsWith('.github/')) || /github\.com/.test(gitRemote(root)),
    infra: {
      tofu: [...new Set(files.filter((f) => f.endsWith('.tf')).map((f) => posix.dirname(f)))],
      compose: files.filter((f) => /^(docker-)?compose(\.[\w-]+)?\.ya?ml$/.test(basename(f))),
      dockerfiles: files.filter((f) => /^Dockerfile(\..+)?$|\.Dockerfile$/.test(basename(f))),
      kubernetes: files.filter((f) => basename(f) === 'Chart.yaml' || /(^|\/)(k8s|kubernetes|helm|charts)\//.test(f)).length,
      serverless: files.filter((f) => /^serverless\.ya?ml$|^template\.ya?ml$|^sam\.ya?ml$/.test(basename(f))),
    },
    adrs,
    agents: AGENT_FILES.filter((f) => files.includes(f) || existsSync(join(root, f))),
    taken: ['architecture', 'manual', 'product/features.json', 'quipu.config.json'].filter((p) => existsSync(join(root, p))),
    graphify: existsSync(join(root, 'graphify-out', 'graph.json')) ? 'graphify-out/graph.json' : null,
  };
}

function gitRemote(root) {
  try {
    return execFileSync('git', ['remote', '-v'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}

