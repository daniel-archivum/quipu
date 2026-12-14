#!/usr/bin/env node
import { relative } from 'node:path';
import { findRoot } from '../src/project.mjs';
import { newApp, newPackage, newService } from '../src/workspace.mjs';
import { newAdr, newRule } from '../src/records.mjs';
import { branchProtection } from '../src/branch-protection.mjs';
import { addCi, addDocs, pinActions } from '../src/ci.mjs';
import { newFeature } from '../src/docs.mjs';
import { testProtected } from '../src/protected.mjs';

const USAGE = `Usage:
  quipu new service <name> [--type api|worker|scheduled-job] [--lang node|python] [--port 8080]
  quipu new app <name>                     static SPA (recommended frontend)
  quipu new package <name>                 shared code or contracts
  quipu new adr "<title>" [--lang en|pt-BR|es]
  quipu new rule <domain> "<title>" [--lang en|pt-BR|es]
  quipu new feature <area.name> "<title>" [--audience user|internal] [--sources "a/**,b/**"]
  quipu add docs [--lang en|pt-BR|es]      architecture and manual folders, maps and features file
  quipu add ci                             quality-gate workflow (with the docs gate), PR template,
                                           deploy template and git hooks
  quipu pin-actions                        pin every GitHub Action to a commit hash
  quipu test-protected                     run the tests of workspaces marked protected
  quipu branch-protection --repo owner/name [--branch main] [--apply]`;

const argv = process.argv.slice(2);
const flags = {};
const positional = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    const key = argv[i].slice(2);
    const value = argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true;
    flags[key] = value;
  } else {
    positional.push(argv[i]);
  }
}

const root = findRoot();
const [cmd, what, ...rest] = positional;

function show(files) {
  for (const f of files) console.log(`created ${relative(root, f)}`);
}

try {
  if (cmd === 'new' && what === 'service') {
    show(newService(root, rest[0], { type: flags.type, lang: flags.lang, port: flags.port ? Number(flags.port) : undefined }));
    console.log('next: npm install && npm run test:changed');
  } else if (cmd === 'new' && what === 'app') {
    show(newApp(root, rest[0]));
  } else if (cmd === 'new' && what === 'package') {
    show(newPackage(root, rest[0]));
  } else if (cmd === 'new' && what === 'adr') {
    show(newAdr(root, rest.join(' '), { lang: flags.lang }));
  } else if (cmd === 'new' && what === 'rule') {
    show(newRule(root, rest[0], rest.slice(1).join(' '), { lang: flags.lang }));
  } else if (cmd === 'new' && what === 'feature') {
    const sources = typeof flags.sources === 'string' ? flags.sources.split(',').map((x) => x.trim()).filter(Boolean) : [];
    show(newFeature(root, rest[0], rest.slice(1).join(' '), { audience: flags.audience, sources }));
  } else if (cmd === 'add' && what === 'docs') {
    show(addDocs(root, typeof flags.lang === 'string' ? flags.lang : undefined));
  } else if (cmd === 'add' && what === 'ci') {
    show(addCi(root));
  } else if (cmd === 'pin-actions') {
    const { pinned, unresolved } = pinActions(root);
    console.log(`pinned ${pinned} reference(s)`);
    if (unresolved.length) {
      console.error(`could not resolve: ${unresolved.join(', ')}`);
      process.exit(1);
    }
  } else if (cmd === 'test-protected') {
    process.exit(testProtected(root));
  } else if (cmd === 'branch-protection') {
    const r = branchProtection(flags.repo, { branch: flags.branch, apply: flags.apply === true });
    console.log(r.printed ?? 'branch protection applied');
  } else {
    console.log(USAGE);
    process.exit(cmd ? 2 : 0);
  }
} catch (err) {
  console.error(`quipu: ${err.message}`);
  process.exit(1);
}
