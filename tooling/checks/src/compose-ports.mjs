import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { finding, rel, walk } from './util.mjs';

const COMPOSE = /^(docker-)?compose(\.[\w-]+)?\.ya?ml$/;
const LOOPBACK = new Set(['127.0.0.1', '::1', '[::1]', 'localhost']);
const ALLOW = /quipu:\s*public-port\s+ADR-?(\d+)/i;

function indent(line) {
  return line.length - line.trimStart().length;
}

function unquote(s) {
  return s.trim().replace(/^['"]|['"]$/g, '');
}

/** `127.0.0.1:8080:80` is loopback; `8080:80`, `0.0.0.0:8080:80` and `80` publish to every interface. */
export function shortSyntaxHost(spec) {
  const value = unquote(spec.replace(/\s+#.*$/, ''));
  const ipv6 = value.match(/^\[([^\]]+)\]:/);
  if (ipv6) return `[${ipv6[1]}]`;
  const parts = value.split(':');
  return parts.length >= 3 ? parts[0] : null;
}

/**
 * No port open directly to the internet (principles §6.1). Docker publishes ports through its
 * own iptables rules and bypasses ufw/firewalld, so a port published without a loopback host
 * IP is exposed even with the firewall "closed". A deliberate exception needs an ADR, written
 * on the line: `- "443:443" # quipu: public-port ADR-0007`.
 */
export function checkComposePorts(root, { adrExists = () => false } = {}) {
  const out = [];
  for (const file of walk(root).filter((f) => COMPOSE.test(basename(f)))) {
    const lines = readFileSync(file, 'utf8').split('\n');
    const where = rel(root, file);
    for (let i = 0; i < lines.length; i++) {
      if (!/^\s*ports:\s*(#.*)?$/.test(lines[i])) continue;
      const base = indent(lines[i]);
      for (let j = i + 1; j < lines.length; j++) {
        const line = lines[j];
        if (!line.trim() || line.trim().startsWith('#')) continue;
        if (indent(line) <= base) break;
        const item = line.trim().match(/^-\s*(.*)$/);
        if (!item) continue;
        let host = null;
        let label = item[1];
        let comment = line;
        if (/^(target|published|host_ip|protocol|mode)\s*:/.test(item[1])) {
          // Long syntax: collect the mapping's keys until the next item.
          const itemIndent = indent(line);
          const block = [item[1]];
          for (let k = j + 1; k < lines.length && lines[k].trim() && indent(lines[k]) > itemIndent; k++) {
            block.push(lines[k].trim());
            comment += lines[k];
          }
          const hostLine = block.find((b) => b.startsWith('host_ip:'));
          host = hostLine ? unquote(hostLine.slice('host_ip:'.length)) : null;
          label = block.join(', ');
        } else {
          host = shortSyntaxHost(item[1]);
        }
        if (host && LOOPBACK.has(host)) continue;
        const allowed = comment.match(ALLOW);
        if (allowed && adrExists(allowed[1])) continue;
        out.push(finding('compose-ports', where,
          allowed
            ? `port "${label}" cites ADR-${allowed[1]}, which does not exist`
            : `port "${label}" is published on every interface; bind it to 127.0.0.1 and expose it through the edge proxy`,
          { line: j + 1 }));
      }
    }
  }
  return out;
}
