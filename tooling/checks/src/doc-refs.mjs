import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { finding, rel, walk } from './util.mjs';

const REF = /`([\w.-]+(?:\/[\w.-]+)+\.(?:ts|tsx|js|jsx|mjs|cjs|py|sql|go|rs|tf|hcl|ya?ml|json|toml|sh))(?::(\d+)(?:-(\d+))?|::([A-Za-z_][\w.]*))?`/g;
const DEFINITION = (name) => new RegExp(
  `(?:\\b(?:def|class|function|const|let|var|interface|type|enum|struct|func|fn|resource|module|variable|output)\\s+"?${name}\\b)|(?:^|\\s)${name}\\s*[:=(]`, 'm');

/**
 * Every code reference in the architecture resolves: `path` exists, `path:line` is inside the
 * file, and `path::symbol` is defined there. Prefer `path::symbol`: inserting lines above a
 * symbol moves `path:line` to the wrong place while it still "resolves".
 */
export function checkDocRefs(root, dir) {
  const out = [];
  for (const file of walk(join(root, dir)).filter((f) => f.endsWith('.md'))) {
    const where = rel(root, file);
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      for (const m of line.matchAll(REF)) {
        const [, path, start, end, symbol] = m;
        const target = join(root, path);
        if (!existsSync(target)) {
          out.push(finding('doc-refs', where, `"${path}" does not exist`, { line: i + 1 }));
          continue;
        }
        const text = readFileSync(target, 'utf8');
        const total = text.split('\n').length;
        const last = Number(end ?? start);
        if (start && last > total) {
          out.push(finding('doc-refs', where, `"${path}:${end ? `${start}-${end}` : start}" is past the end of the file (${total} lines)`, { line: i + 1 }));
        }
        if (symbol) {
          const name = symbol.split('.').pop();
          if (!DEFINITION(name).test(text)) {
            out.push(finding('doc-refs', where, `"${symbol}" is not defined in ${path}`, { line: i + 1 }));
          }
        }
      }
    });
  }
  return out;
}
