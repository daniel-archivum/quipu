import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { render } from './render.mjs';
import { NAME } from './project.mjs';
import { architectureStub } from './docs.mjs';

const TEMPLATES = fileURLToPath(new URL('../templates/', import.meta.url));
export const SERVICE_TYPES = ['api', 'worker', 'scheduled-job'];
export const SERVICE_LANGS = ['node', 'python'];

function checkName(name) {
  if (!NAME.test(name ?? '')) {
    throw new Error(`invalid name "${name}": use lowercase letters, digits and hyphens (3-40 chars)`);
  }
}

/** `quipu new service <name> --type api|worker|scheduled-job --lang node|python [--port n]` */
export function newService(root, name, { type = 'api', lang = 'node', port = 8080 } = {}) {
  checkName(name);
  if (!SERVICE_TYPES.includes(type)) throw new Error(`--type must be one of: ${SERVICE_TYPES.join(', ')}`);
  if (!SERVICE_LANGS.includes(lang)) throw new Error(`--lang must be one of: ${SERVICE_LANGS.join(', ')}`);
  if (!Number.isInteger(Number(port)) || port < 1024 || port > 65535) throw new Error('--port must be between 1024 and 65535');
  const dest = join(root, 'services', name);
  if (existsSync(dest)) throw new Error(`services/${name} already exists`);
  const files = render(join(TEMPLATES, `service-${lang}`), dest, {
    name, type, port, module: name.replace(/-/g, '_'),
  });
  return [...files, ...architectureStub(root, { name, kind: 'service', folder: 'services' })];
}

/** `quipu new app <name>`: a static SPA (principles §6.4). */
export function newApp(root, name) {
  checkName(name);
  const dest = join(root, 'apps', name);
  if (existsSync(dest)) throw new Error(`apps/${name} already exists`);
  const files = render(join(TEMPLATES, 'app-spa'), dest, { name });
  return [...files, ...architectureStub(root, { name, kind: 'app', folder: 'apps' })];
}

/** `quipu new package <name>`: shared code and contracts live here, never in a service. */
export function newPackage(root, name) {
  checkName(name);
  const dest = join(root, 'packages', name);
  if (existsSync(dest)) throw new Error(`packages/${name} already exists`);
  return render(join(TEMPLATES, 'package'), dest, { name });
}
