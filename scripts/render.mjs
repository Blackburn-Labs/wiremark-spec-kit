#!/usr/bin/env node
// Validate and render the ```wireframe blocks in a Markdown file (usually a
// Spec Kit spec.md) with the wiremark CLI.
//
//   node render.mjs <spec.md> [--out-dir <dir>] [--check] [--theme light|dark]
//                   [--heading <text>] [--flow-direction LR|TD] [--no-flow]
//                   [--emit-flow <name>]
//
// Output, in --out-dir:
//   screen.<NN>.<id>.svg        one per block, numbered in spec order
//   screens.flow.svg            all screens as one flow chart, or, when the
//   screens.flow.<name>.svg     wireframes section has "### <Name> flow"
//                               subheadings, one chart per subheading
//   .wiremark-render.json       the files this script wrote, so files from an
//                               earlier run that are no longer produced (a
//                               renamed or removed screen) are deleted. Files
//                               the script did not write are never touched.
//
// A flow chart includes its own screens plus every screen they link to with
// to=#id, so a shared screen (e.g. sign-in) appears in each flow that uses it
// while being written once in the spec. Any document also pulls in the blocks
// defining the frames it uses as background=#id.
//
// --check validates only and writes nothing. --emit-flow prints the combined
// wiremark source of one flow ("" for the single flow) instead of rendering.
// Problems are reported against spec.md's own line numbers.
//
// The CLI is found as: $WIREMARK_CLI (a command line), then `wiremark` on
// PATH, then `npx --yes @wiremark/cli`. No dependencies beyond Node 18+.
//
// Exit codes: 0 all rendered (warnings allowed), 1 something failed,
// 2 bad arguments or no CLI available.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const USAGE = `usage: node render.mjs <spec.md> [--out-dir <dir> | --check] [--theme light|dark]
                      [--heading <text>] [--flow-direction LR|TD] [--no-flow] [--emit-flow <name>]`;
const MANIFEST = '.wiremark-render.json';

class UsageError extends Error {}

export function parseArgs(argv) {
  const args = { input: null, outDir: null, theme: null, check: false, heading: 'Wireframes',
    direction: 'LR', flow: true, emitFlow: null };
  const value = (i, flag) => {
    if (argv[i] === undefined) throw new UsageError(`${flag} requires a value`);
    return argv[i];
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--check') args.check = true;
    else if (a === '--no-flow') args.flow = false;
    else if (a === '--out-dir' || a === '-d') args.outDir = value(++i, a);
    else if (a === '--theme') args.theme = value(++i, a);
    else if (a === '--heading') args.heading = value(++i, a);
    else if (a === '--emit-flow') args.emitFlow = value(++i, a);
    else if (a === '--flow-direction') {
      args.direction = value(++i, a).toUpperCase();
      if (!['LR', 'TD'].includes(args.direction)) throw new UsageError('--flow-direction must be LR or TD');
    } else if (a === '-h' || a === '--help') args.help = true;
    else if (!a.startsWith('-') && !args.input) args.input = a;
    else throw new UsageError(`unexpected argument: ${a}`);
  }
  if (args.help) return args;
  if (!args.input) throw new UsageError('missing <spec.md>');
  if (!args.check && !args.outDir && args.emitFlow === null) {
    throw new UsageError('--out-dir is required unless --check or --emit-flow is given');
  }
  return args;
}

/** Lowercase, hyphenated, filename-safe; "" when nothing usable is left. */
export function slug(text) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/**
 * Find every ```wireframe (or ~~~wireframe) block with the spec lines of its
 * body, and the "### ..." subheading of the wireframes section it sits under.
 */
export function extractBlocks(markdown, heading = 'Wireframes') {
  const lines = markdown.split(/\r?\n/);
  const blocks = [];
  let inSection = false;
  let group = null;
  for (let i = 0; i < lines.length; i++) {
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(lines[i]);
    if (h) {
      const level = h[1].length;
      if (level === 2) { inSection = h[2].trim().toLowerCase() === heading.toLowerCase(); group = null; }
      else if (level < 2) { inSection = false; group = null; }
      else if (level === 3 && inSection) group = h[2].trim();
      continue;
    }
    const open = /^( {0,3})(`{3,}|~{3,})\s*wireframe\b/.exec(lines[i]);
    if (!open) continue;
    const [, indent, fence] = open;
    const body = [];
    let j = i + 1;
    for (; j < lines.length; j++) {
      const close = /^ {0,3}(`{3,}|~{3,})\s*$/.exec(lines[j]);
      if (close && close[1][0] === fence[0] && close[1].length >= fence.length) break;
      const text = lines[j].startsWith(indent) ? lines[j].slice(indent.length) : lines[j];
      body.push({ text, specLine: j + 1 });
    }
    blocks.push({ fenceLine: i + 1, body, group: inSection ? group : null });
    i = j;
  }
  return blocks;
}

/** Frames a block defines, links it makes, and backgrounds it uses. */
function analyze(block) {
  block.frames = [];
  block.links = new Set();
  block.backgrounds = new Set();
  let allHidden = true;
  for (const { text } of block.body) {
    if (/^Wireframe\b/.test(text)) {
      const id = /(?:^|\s)#([A-Za-z0-9_-]+)/.exec(text);
      if (id) block.frames.push(id[1]);
      if (!/\bvisible=false\b/.test(text)) allHidden = false;
    }
    // Keep quoted labels together and stop at real comments, so drawn text
    // such as "Go to=#example" cannot add a screen to a flow.
    const tokens = text.match(/\/\/.*|(?:[^\s"/]|\/(?!\/)|"[^"]*")+/g) || [];
    for (const token of tokens) {
      if (token.startsWith('//')) break;
      const ref = /^(to|href|background)=(?:"([^"]*)"|([^\s"]+))$/.exec(token);
      if (!ref) continue;
      const value = ref[2] ?? ref[3];
      const targets = ref[1] === 'background' ? [value] : value.split(',');
      for (const part of targets) {
        const target = /^#?([A-Za-z0-9_-]+)$/.exec(part.trim());
        if (target) (ref[1] === 'background' ? block.backgrounds : block.links).add(target[1]);
      }
    }
  }
  block.hidden = block.frames.length > 0 && allHidden;
}

/** Name the per-screen files screen.<NN>.<id>, numbered in spec order. */
function nameScreens(blocks) {
  const screens = blocks.filter((b) => !b.hidden);
  const width = Math.max(2, String(screens.length).length);
  const used = new Set();
  screens.forEach((b, n) => {
    let id = slug(b.frames[0] || '') || `wireframe-${n + 1}`;
    for (let k = 2; used.has(id); k++) id = `${slug(b.frames[0] || '') || 'wireframe'}-${k}`;
    used.add(id);
    b.id = id;
    b.file = `screen.${String(n + 1).padStart(width, '0')}.${id}`;
  });
  return screens;
}

/** The blocks defining `frames`, plus their background frames, transitively. */
function withBackgrounds(start, byFrame) {
  const out = new Set(start);
  const queue = [...start];
  while (queue.length) {
    const b = queue.pop();
    for (const bg of b.backgrounds) {
      const def = byFrame.get(bg);
      if (def && !out.has(def)) { out.add(def); queue.push(def); }
    }
  }
  return out;
}

/** Flow charts to draw: one for all screens, or one per "### ..." subheading. */
export function planFlows(blocks, screens) {
  const byFrame = new Map();
  for (const b of blocks) for (const f of b.frames) if (!byFrame.has(f)) byFrame.set(f, b);
  const groups = [...new Set(screens.map((b) => b.group).filter(Boolean))];
  const flows = [];
  if (groups.length === 0) {
    flows.push({ name: '', file: 'screens.flow', members: new Set(screens) });
  } else {
    const used = new Set();
    for (const g of groups) {
      let name = slug(g.replace(/\bflows?\s*$/i, '')) || slug(g) || 'flow';
      for (let k = 2; used.has(name); k++) name = `${slug(g) || 'flow'}-${k}`;
      used.add(name);
      const own = screens.filter((b) => b.group === g);
      const members = new Set(own);
      for (const b of own) for (const target of b.links) {
        const def = byFrame.get(target);
        if (def && !def.hidden) members.add(def);
      }
      flows.push({ name, heading: g, file: `screens.flow.${name}`, members });
    }
  }
  for (const f of flows) {
    f.screenCount = f.members.size;
    f.blocks = [...withBackgrounds(f.members, byFrame)].sort((a, b) => a.fenceLine - b.fenceLine);
  }
  return { flows: flows.filter((f) => f.screenCount >= 2), byFrame };
}

/** Join blocks into one wiremark document, remembering each line's spec line. */
function compose(blocks, direction) {
  const lines = [];
  if (direction) lines.push({ text: `Flow ${direction}`, specLine: null }, { text: '', specLine: null });
  for (const b of blocks) {
    for (const l of b.body) if (!(direction && /^Flow\s+(LR|TD)\s*$/.test(l.text))) lines.push(l);
    lines.push({ text: '', specLine: null });
  }
  return lines;
}

function findCli() {
  const win = process.platform === 'win32';
  if (process.env.WIREMARK_CLI) {
    const [cmd, ...pre] = process.env.WIREMARK_CLI.split(' ').filter(Boolean);
    return { cmd, pre, shell: win };
  }
  const probe = spawnSync('wiremark', ['--help'], { stdio: 'ignore', shell: win });
  if (!probe.error && probe.status === 0) return { cmd: 'wiremark', pre: [], shell: win };
  const npx = spawnSync('npx', ['--version'], { stdio: 'ignore', shell: win });
  if (!npx.error && npx.status === 0) return { cmd: 'npx', pre: ['--yes', '@wiremark/cli'], shell: win };
  return null;
}

function readManifest(outDir) {
  try {
    const files = JSON.parse(readFileSync(join(outDir, MANIFEST), 'utf8')).files;
    return Array.isArray(files) ? files.filter((f) => typeof f === 'string' && f === basename(f)) : [];
  } catch {
    return [];
  }
}

export function main(argv, out = console.log, err = console.error) {
  let args;
  try {
    args = parseArgs(argv);
  } catch (e) {
    if (!(e instanceof UsageError)) throw e;
    err(`error: ${e.message}\n${USAGE}`);
    return 2;
  }
  if (args.help) { out(USAGE); return 0; }

  let markdown;
  try {
    markdown = readFileSync(resolve(args.input), 'utf8');
  } catch (e) {
    err(`error: cannot read ${args.input}: ${e.message}`);
    return 2;
  }

  const blocks = extractBlocks(markdown, args.heading);
  blocks.forEach(analyze);
  const screens = nameScreens(blocks);
  const { flows, byFrame } = args.flow || args.emitFlow !== null ? planFlows(blocks, screens) : { flows: [], byFrame: new Map() };

  if (args.emitFlow !== null) {
    const flow = flows.find((f) => f.name === args.emitFlow);
    if (!flow) {
      err(`error: no flow named "${args.emitFlow}"; available: ${flows.map((f) => JSON.stringify(f.name)).join(', ') || 'none'}`);
      return 1;
    }
    out(compose(flow.blocks, args.direction).map((l) => l.text).join('\n'));
    return 0;
  }
  if (screens.length === 0) {
    out(`${args.input}: no wireframe blocks found`);
    return 0;
  }

  // One wiremark document per screen (plus the background frames it uses) and per flow.
  const docs = [];
  for (const b of screens) {
    const set = [...withBackgrounds([b], byFrame)].sort((x, y) => x.fenceLine - y.fenceLine);
    docs.push({ kind: 'screen', block: b, file: b.file, lines: compose(set, null) });
  }
  for (const f of flows) docs.push({ kind: 'flow', flow: f, file: f.file, lines: compose(f.blocks, args.direction) });

  const cli = findCli();
  if (!cli) {
    err('error: the wiremark CLI was not found. Install Node.js 18+ (for npx), or run: npm install -g @wiremark/cli');
    return 2;
  }

  const work = mkdtempSync(join(tmpdir(), 'wiremark-spec-kit-'));
  const outDir = args.check ? join(work, 'out') : resolve(args.outDir);
  mkdirSync(outDir, { recursive: true });
  for (const d of docs) {
    d.input = join(work, `${d.file}.wiremark`);
    writeFileSync(d.input, d.lines.map((l) => l.text).join('\n') + '\n', 'utf8');
  }
  const cliArgs = [...cli.pre, ...docs.map((d) => d.input), '-d', outDir];
  if (args.theme) cliArgs.push('--theme', args.theme);
  const run = spawnSync(cli.cmd, cliArgs, { encoding: 'utf8', shell: cli.shell });
  if (run.error) {
    rmSync(work, { recursive: true, force: true });
    err(`error: could not run the wiremark CLI: ${run.error.message}`);
    return 2;
  }

  // Re-point "<temp input>: severity: message (line N)" at spec.md's own lines.
  const failed = new Set();
  const seen = new Set();
  let warnings = 0;
  let unmatched = 0;
  for (const line of (run.stderr || '').split('\n').filter(Boolean)) {
    const d = docs.find((x) => line.includes(x.input));
    if (!d) { err(line); unmatched++; continue; }
    let rest = line.slice(line.indexOf(d.input) + d.input.length).replace(/^:\s*/, '');
    let specLine = d.kind === 'screen' ? d.block.fenceLine : null;
    rest = rest.replace(/\s*\(line (\d+)\)/, (_, n) => {
      specLine = d.lines[Number(n) - 1]?.specLine ?? specLine;
      return '';
    });
    const isError = /^error\b/.test(rest);
    if (isError) failed.add(d);
    const where = d.kind === 'screen' ? `#${d.block.id}` : d.file;
    const msg = `${args.input}${specLine ? `:${specLine}` : ''}: ${where}: ${rest}`;
    // A flow repeats its screens' problems; report each one once.
    const key = `${specLine}|${rest}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!isError) warnings++;
    err(msg);
  }
  if (run.status !== 0 && failed.size === 0) {
    rmSync(work, { recursive: true, force: true });
    if (!unmatched) err((run.stdout || '').trim());
    err(`error: the wiremark CLI exited with status ${run.status}`);
    return 1;
  }
  rmSync(work, { recursive: true, force: true }); // a --check outDir lives in work and goes too

  const ok = docs.filter((d) => !failed.has(d));
  const badScreens = docs.filter((d) => d.kind === 'screen' && failed.has(d));
  const badFlows = docs.filter((d) => d.kind === 'flow' && failed.has(d));

  if (!args.check) {
    // Files an earlier run wrote that this run did not (re)write are removed:
    // renamed or deleted screens, and renders that failed this time, so no
    // out-of-date picture is left looking current.
    const written = ok.map((d) => `${d.file}.svg`);
    for (const old of readManifest(outDir)) {
      if (!written.includes(old) && existsSync(join(outDir, old))) {
        unlinkSync(join(outDir, old));
        out(`removed stale ${join(args.outDir, old)}`);
      }
    }
    writeFileSync(join(outDir, MANIFEST), JSON.stringify({ files: written }, null, 2) + '\n', 'utf8');
    for (const d of ok) out(join(args.outDir, `${d.file}.svg`));
  }

  const okScreens = screens.length - badScreens.length;
  let summary = `${okScreens}/${screens.length} screen(s) ${args.check ? 'valid' : 'rendered'}`;
  if (flows.length) summary += `, ${flows.length - badFlows.length}/${flows.length} flow chart(s)`;
  if (warnings) summary += `, ${warnings} warning(s)`;
  if (badScreens.length) summary += `; failed: ${badScreens.map((d) => '#' + d.block.id).join(', ')}`;
  if (badFlows.length) summary += `; flow charts not drawn: ${badFlows.map((d) => d.file).join(', ')}`;
  out(summary);
  return failed.size ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
