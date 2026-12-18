import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { main } from '../scripts/render.mjs';

const SCRIPT = fileURLToPath(new URL('../scripts/render.mjs', import.meta.url));
const FIXTURE = readFileSync(new URL('fixtures/branching.md', import.meta.url), 'utf8');
const CLI = process.env.WIREMARK_TEST_CLI;

function workspace(t, markdown = FIXTURE) {
  const dir = mkdtempSync(join(tmpdir(), 'wiremark-spec-kit-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const input = join(dir, 'spec.md');
  writeFileSync(input, markdown);
  return { dir, input, out: join(dir, 'out') };
}

function emit(t, markdown, name = 'sign-in') {
  const { input } = workspace(t, markdown);
  const output = [], errors = [];
  const status = main([input, '--emit-flow', name], (text) => output.push(text), (text) => errors.push(text));
  assert.equal(status, 0, errors.join('\n'));
  return output.join('\n');
}

function spec(link, extra = '') {
  return `# Feature
## Wireframes
### Sign-in flow
\`\`\`wireframe
Wireframe #login
  Button "Continue" ${link}
${extra}
\`\`\`
### Destinations flow
\`\`\`wireframe
Wireframe #members
\`\`\`
\`\`\`wireframe
Wireframe #admins
\`\`\`
### Other flow
\`\`\`wireframe
Wireframe #phantom
\`\`\`
`;
}

test('the original sign-in flow includes all three destination screens', (t) => {
  const source = emit(t, FIXTURE);
  for (const id of ['sign-in', 'member-home', 'admin-home', 'login-error']) {
    assert.ok(source.includes(`Wireframe #${id}`), `missing ${id}`);
  }
  assert.equal((source.match(/^Wireframe /gm) || []).length, 4);
});

for (const link of ['to=#members,#admins', 'href=#members,#admins', 'to=members,admins',
  'href=members,admins', 'to="#members, #admins"', 'href="members,admins"',
  'to=#members,#admins,#members']) {
  test(`flow discovery supports ${link}`, (t) => {
    const source = emit(t, spec(link));
    assert.match(source, /Wireframe #members/);
    assert.match(source, /Wireframe #admins/);
    assert.equal((source.match(/^Wireframe /gm) || []).length, 3);
  });
}

test('labels and comments cannot add phantom destination screens', (t) => {
  const source = emit(t, spec('to=#members,#admins// href=#phantom',
    '  Typography "Read to=#phantom or href=#phantom here."\n  // to=#phantom'));
  assert.match(source, /Wireframe #members/);
  assert.match(source, /Wireframe #admins/);
  assert.doesNotMatch(source, /^Wireframe #phantom/m);
});

for (const background of ['#shell', 'shell', '"#shell"']) {
  test(`shared background ${background} is retained without adding a screen`, (t) => {
    const markdown = spec('to=#members,#admins').replace('Wireframe #login', `Wireframe #login background=${background}`)
      + '\n```wireframe\nWireframe #shell visible=false\n  Anchor #content\n```\n';
    const source = emit(t, markdown);
    assert.match(source, /Wireframe #shell visible=false/);
    assert.equal((source.match(/^Wireframe /gm) || []).length, 4);
  });
}

test('ungrouped flow still contains every screen', (t) => {
  const source = emit(t, FIXTURE.replace(/^### .*\n/gm, ''), '');
  assert.equal((source.match(/^Wireframe /gm) || []).length, 4);
});

test('large destination lists are complete, deduplicated and deterministic', (t) => {
  const ids = Array.from({ length: 100 }, (_, i) => `screen-${i}`);
  const markdown = `## Wireframes\n### Sign-in flow\n\`\`\`wireframe\nWireframe #login\n  Button "Branch" to=${[...ids, ...ids].map((id) => `#${id}`).join(',')}\n\`\`\`\n### Destinations flow\n`
    + ids.map((id) => `\`\`\`wireframe\nWireframe #${id}\n\`\`\`\n`).join('\n');
  const source = emit(t, markdown);
  assert.equal((source.match(/^Wireframe /gm) || []).length, 101);
  assert.equal(source, emit(t, markdown));
});

function run(input, args, env = {}) {
  const childEnv = { ...process.env, WIREMARK_CLI: `${process.execPath} ${CLI}`, ...env };
  return spawnSync(process.execPath, [SCRIPT, input, ...args], { env: childEnv, encoding: 'utf8' });
}

for (const theme of ['light', 'dark']) for (const direction of ['LR', 'TD']) {
  test(`published CLI renders grouped branching and nested cells (${theme}, ${direction})`, { skip: !CLI }, (t) => {
    const markdown = FIXTURE.replace('  Typography h5 "Member home"',
      '  Table\n    TableRow\n      TableCell "Ada"\n      TableCell\n        TextField "Role" value="Editor"\n      TableCell\n        Button "Edit" outlined\n  Typography h5 "Member home"');
    const w = workspace(t, markdown);
    const result = run(w.input, ['--out-dir', w.out, '--theme', theme, '--flow-direction', direction]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stderr, '');
    assert.match(result.stdout, /4\/4 screen\(s\) rendered, 2\/2 flow chart\(s\)/);
    const flow = readFileSync(join(w.out, 'screens.flow.sign-in.svg'), 'utf8');
    for (const label of ['Admin home', 'Unable to sign in', 'Sign out / Switch account', '>Edit</text>', '>Editor</text>']) {
      assert.ok(flow.includes(label), `missing ${label}`);
    }
    assert.doesNotMatch(flow, /NaN|Infinity|>Cell<\/text>/);
  });
}

test('new leaf-child warnings map to spec lines without failing validation', { skip: !CLI }, (t) => {
  const w = workspace(t, '## Wireframes\n```wireframe\nWireframe #x\n  Button "Save"\n    Typography "Ignored"\n```\n');
  const result = run(w.input, ['--check', '--out-dir', w.out]);
  assert.equal(result.status, 0, result.stderr);
  assert.ok(result.stderr.includes(`${w.input}:4:`));
  assert.match(result.stderr, /warning.*leaf|leaf.*children/i);
  assert.equal(existsSync(w.out), false, '--check must not write the requested output directory');
});

test('hard errors retain spec line numbers and a failing exit status', { skip: !CLI }, (t) => {
  const w = workspace(t, '## Wireframes\n```wireframe\nWireframe #x\n  Frobnicate\n```\n');
  const result = run(w.input, ['--check']);
  assert.equal(result.status, 1);
  assert.ok(result.stderr.includes(`${w.input}:4:`));
  assert.match(result.stderr, /error.*Frobnicate/);
});

test('rerendering removes renamed previews and preserves unrelated files', { skip: !CLI }, (t) => {
  const w = workspace(t);
  assert.equal(run(w.input, ['--out-dir', w.out]).status, 0);
  writeFileSync(join(w.out, 'user-owned.svg'), 'keep me');
  writeFileSync(w.input, FIXTURE.replaceAll('member-home', 'member-renamed'));
  const result = run(w.input, ['--out-dir', w.out]);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(existsSync(join(w.out, 'screen.02.member-home.svg')), false);
  assert.ok(existsSync(join(w.out, 'screen.02.member-renamed.svg')));
  assert.equal(readFileSync(join(w.out, 'user-owned.svg'), 'utf8'), 'keep me');
});

function cliWrapper(bin, name, log) {
  const file = join(bin, name);
  writeFileSync(file, `#!${process.execPath}
import { appendFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const args = process.argv.slice(2);
appendFileSync(${JSON.stringify(log)}, ${JSON.stringify(name + ':')} + JSON.stringify(args) + '\\n');
if (args[0] === '--help' || args[0] === '--version') process.exit(0);
const forwarded = ${JSON.stringify(name)} === 'npx' ? args.slice(2) : args;
const run = spawnSync(${JSON.stringify(process.execPath)}, [${JSON.stringify(CLI ? resolve(CLI) : '')}, ...forwarded], { stdio: 'inherit' });
process.exit(run.status ?? 1);
`, { mode: 0o755 });
  // ESM extension handling for the executable wrapper's extensionless name.
  writeFileSync(join(bin, 'package.json'), '{"type":"module"}\n');
}

for (const mode of ['configured', 'PATH', 'npx']) {
  test(`CLI discovery renders with the published engine through ${mode}`, { skip: !CLI || process.platform === 'win32' }, (t) => {
    const w = workspace(t);
    const bin = join(w.dir, 'bin'); mkdirSync(bin);
    const log = join(w.dir, 'calls.log');
    if (mode !== 'npx') cliWrapper(bin, 'wiremark', log);
    cliWrapper(bin, 'npx', log);
    const result = run(w.input, ['--check'], { PATH: bin, WIREMARK_CLI: mode === 'configured' ? `${process.execPath} ${CLI}` : '' });
    assert.equal(result.status, 0, result.stderr);
    if (mode === 'configured') assert.equal(existsSync(log), false);
    else {
      const calls = readFileSync(log, 'utf8');
      assert.ok(calls.includes(mode === 'PATH' ? 'wiremark:["--help"]' : 'npx:["--version"]'));
      if (mode === 'PATH') assert.doesNotMatch(calls, /npx:/);
      else assert.ok(calls.includes('npx:["--yes","@wiremark/cli"'));
    }
  });
}
