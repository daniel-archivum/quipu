import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const VARIANT = /@([\w,-]+)(?=\.|$)/;

/**
 * Copies a template folder into `dest`, replacing `{{key}}` in file names and contents.
 *
 * Variants: a file named `main@api.mjs` is copied as `main.mjs` only when `vars.type` is
 * `api`; `compose@worker,scheduled-job.yaml` matches either type. `_gitignore` becomes
 * `.gitignore`. Existing files are never overwritten.
 */
export function render(templateDir, dest, vars) {
  const written = [];
  const fill = (s) => s.replace(/\{\{(\w+)\}\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  const visit = (src, out) => {
    for (const entry of readdirSync(src, { withFileTypes: true })) {
      let name = entry.name;
      const variant = name.match(VARIANT);
      if (variant) {
        if (!variant[1].split(',').includes(vars.type)) continue;
        name = name.replace(VARIANT, '');
      }
      if (name.startsWith('_')) name = `.${name.slice(1)}`;
      const target = join(out, fill(name));
      if (entry.isDirectory()) {
        visit(join(src, entry.name), target);
        continue;
      }
      if (existsSync(target)) throw new Error(`refusing to overwrite ${target}`);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, fill(readFileSync(join(src, entry.name), 'utf8')));
      written.push(target);
    }
  };
  visit(templateDir, dest);
  return written.sort();
}
