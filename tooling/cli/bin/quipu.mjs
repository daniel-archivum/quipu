#!/usr/bin/env node
import { relative } from 'node:path';
import { findRoot } from '../src/project.mjs';
import { newApp, newPackage, newService } from '../src/workspace.mjs';
import { newAdr, newRule } from '../src/records.mjs';
import { branchProtection } from '../src/branch-protection.mjs';
import { addCi, addDocs, pinActions } from '../src/ci.mjs';
import { newFeature } from '../src/docs.mjs';
import { testProtected } from '../src/protected.mjs';
import { runTask } from '../src/run.mjs';
import { adopt, prune, undo, update } from '../src/adopt/adopt.mjs';
import { execFileSync } from 'node:child_process';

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
  quipu branch-protection --repo owner/name [--branch main] [--apply]
  quipu run <task> [--base <ref>]          run a task (lint, test…) in every workspace, or only in
                                           those changed since <ref>

Existing repositories:
  quipu adopt [--level 0|1|2] [--lang en|pt-BR|es] [--docs-dir <dir>] [--yes] [--dry-run]
                                           apply Quipu without moving code: detect, configure,
                                           record today's problems in a baseline, write a report
  quipu adopt --update [--yes]             apply answers from .quipu/answers.json, refresh tooling
  quipu adopt --undo [--force]             remove what the adoption added
  quipu baseline prune                     drop fixed problems from the baseline (it only shrinks)`;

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

function gitTop() {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return process.cwd();
  }
}

const root = typeof flags.root === 'string' ? flags.root : positional[0] === 'adopt' ? gitTop() : findRoot();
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
  } else if (cmd === 'adopt' && flags.undo) {
    const r = undo(root, { force: flags.force === true });
    for (const f of r.removed) console.log(`removed ${f}`);
    for (const f of r.kept) console.log(`kept ${f} (edited since the adoption; --force removes it)`);
    console.log('removed .quipu/tooling and the Quipu blocks in AGENTS.md and CLAUDE.md');
  } else if (cmd === 'adopt' && flags.update) {
    const r = update(root, { acceptSuggestions: flags.yes === true });
    for (const e of r.added) console.log(`configured ${e.path} as ${e.kind}${e.type ? ` (${e.type})` : ''}`);
    for (const f of r.created) console.log(`created ${f}`);
    console.log(`baseline: ${r.removed} fixed problem(s) removed; open questions: ${r.open}`);
  } else if (cmd === 'adopt') {
    const level = flags.level === undefined ? 1 : Number(flags.level);
    const r = adopt(root, {
      level, lang: typeof flags.lang === 'string' ? flags.lang : 'en',
      docsDir: typeof flags['docs-dir'] === 'string' ? flags['docs-dir'] : '.',
      acceptSuggestions: flags.yes === true, dryRun: flags['dry-run'] === true,
    });
    const open = r.questions.filter((q) => !q.answer).length;
    console.log(`units: ${r.detection.units.length} found, ${r.entries.length} configured; open questions: ${open}`);
    if (r.dryRun) {
      console.log('dry run, nothing written. Would create:');
      for (const f of r.files) console.log(`  ${f}`);
    } else {
      console.log(`baseline: ${r.count} existing problem(s) recorded; they warn, new ones block`);
      for (const b of r.blocks) console.log(`${b.created ? 'created' : 'added a block to'} ${b.file}`);
      console.log('report: .quipu/adoption-report.md');
      console.log(`next: read the report, answer .quipu/answers.json, then:\n  git add ${[...new Set([...r.files.map((f) => f.split('/')[0]), ...r.blocks.map((b) => b.file)])].sort().join(' ')}`);
    }
  } else if (cmd === 'baseline' && what === 'prune') {
    const r = prune(root);
    console.log(`baseline: ${r.removed} fixed problem(s) removed, ${r.list.length} entr${r.list.length === 1 ? 'y' : 'ies'} left`);
  } else if (cmd === 'run' && what) {
    process.exit(runTask(root, what, { base: typeof flags.base === 'string' ? flags.base : undefined }));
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
