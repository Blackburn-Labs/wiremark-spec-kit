# Wiremark Wireframes for Spec Kit

A [Spec Kit](https://github.com/github/spec-kit) extension that adds
low-fidelity UI wireframes to your specs, written in
[wiremark](https://wiremark.dev): a plain-text wireframe format that AI
agents can write and people can read.

The wireframes live **inside `spec.md`** as fenced ` ```wireframe ` blocks:

- **Versioned with the spec.** They are text, so they are committed, branched
  and merged in git with everything else.
- **Reviewable in pull requests.** A change shows up as a readable diff
  ("added a Cancel button"), not as a changed binary or SVG blob.
- **Followed downstream.** `/speckit.plan`, `/speckit.tasks` and
  `/speckit.implement` already read `spec.md`, so they see the wireframes
  with no extra wiring.
- **Readable by the agent.** The agent can read a wireframe back and check
  the implementation against it, not just generate it.

```wireframe
Wireframe #login mobile
  Stack column gap=2
    Typography h4 "Sign in"
    TextField "Email"
    TextField "Password"
    Button "Sign in" contained to=#dashboard
```

Rendered on demand to a hand-drawn SVG preview.

## Workflow

```
/speckit.specify
      ↓  (automatic) /speckit.wiremark.generate  sketches each screen into spec.md
/speckit.clarify
      ↓  (automatic) /speckit.wiremark.generate  updates only the screens the answers changed
/speckit.plan
      ↑  (automatic, before) /speckit.wiremark.check  validates and checks coverage
/speckit.tasks → /speckit.implement   (read the wireframes from spec.md)

Any time: /speckit.wiremark.render (SVG previews + flow charts)
          /speckit.wiremark.review (full review, git diff summary, sign-off)
```

Features without a UI are skipped: generate says so in one line and writes
nothing, and check stays silent.

## Installation

Requires Spec Kit 1.0+ and, for validation and previews, Node.js 18+ (the
wiremark CLI runs through `npx`, or install it with
`npm install -g @wiremark/cli`). Use CLI 0.3.0+ for branching navigation and
nested `TableCell` content. This extension does not bundle Core or CLI; update
an older global CLI with `npm install -g @wiremark/cli@latest`.

Latest release:

```bash
specify extension add --from https://github.com/Blackburn-Labs/wiremark-spec-kit/releases/latest/download/wiremark-spec-kit.zip
```

A specific version (replace `v0.1.1`):

```bash
specify extension add --from https://github.com/Blackburn-Labs/wiremark-spec-kit/releases/download/v0.1.1/wiremark-spec-kit.zip
```

To upgrade, run the latest-release command again with `--force`.

Starting a new project? Add it at init:

```bash
specify init my-app --integration claude --extension https://github.com/Blackburn-Labs/wiremark-spec-kit/releases/latest/download/wiremark-spec-kit.zip
```

From a local checkout:

```bash
git clone https://github.com/Blackburn-Labs/wiremark-spec-kit
specify extension add --dev /path/to/wiremark-spec-kit
```

## Commands

| Command | What it does |
|---------|--------------|
| `/speckit.wiremark.generate` | Writes one wireframe per screen into a `## Wireframes` section of `spec.md`, tagged with the user stories and requirements it covers. Run again after the spec changes, it edits only the affected screens and leaves every other block untouched |
| `/speckit.wiremark.check` | Quick gate before planning: validates the blocks and checks that every story has a screen and every link has a target. One line when all is well |
| `/speckit.wiremark.render` | Renders the SVG previews and flow charts (see below) |
| `/speckit.wiremark.review` | Full review: coverage, navigation, wording and dead ends, a plain-words summary of the git diff, and sign-off |

Agents that use skills show these with hyphens: in Claude Code and Copilot
they are `/speckit-wiremark-generate`, `/speckit-wiremark-check`,
`/speckit-wiremark-render` and `/speckit-wiremark-review`.

## Previews and flow charts

`/speckit.wiremark.render` writes to `specs/<feature>/wireframes/`:

| File | What it is |
|------|------------|
| `screen.01.login.svg`, `screen.02.home.svg`, ... | One per screen, numbered in the order the spec lists them |
| `screens.flow.svg` | All screens as one flow chart, with an arrow for every `to=#id` link |
| `screens.flow.<name>.svg` | One chart per flow, when the wireframes section is split into `### <Name> flow` subheadings (e.g. `screens.flow.customers.svg`, `screens.flow.admin.svg`) |

A screen shared between flows, such as sign-in, is written once in the spec
and appears in every flow that links to it. Previews of screens that were
renamed or removed are deleted on the next render; other files in the folder
are left alone.

An action can branch to several screens with `to=#members,#admins` (or the
`href=` alias). Every target is included when pulling shared screens into a
flow, and every target must exist. Bare targets such as `to=members,admins`
also work. Flow arrows show all destinations; clicking an action follows the
first one. Routing conditions belong in the spec prose.

## Hooks

All three run automatically. To turn one off, set `enabled: false` on it in
`.specify/extensions.yml`.

| Hook | Runs |
|------|------|
| `after_specify` | `/speckit.wiremark.generate`: sketch the screens |
| `after_clarify` | `/speckit.wiremark.generate`: update the affected screens |
| `before_plan` | `/speckit.wiremark.check`: stop only if the wireframes are broken or miss part of the spec |

## Configuration

Copy `config-template.yml` to `.specify/extensions/wiremark/wiremark-config.yml`.
Every setting is optional:

```yaml
wireframes:
  heading: "Wireframes"   # spec.md section heading
  preset: "auto"          # auto | mobile | portrait | landscape
render:
  out_dir: "specs/{feature}/wireframes"
  theme: "light"          # light | dark
  flow: true              # draw the flow chart(s)
  flow_direction: "LR"    # LR | TD
```

The SVG previews are derived from `spec.md`. Commit them if you want images
in pull requests, or add the folder to `.gitignore`.

## Viewing wireframes elsewhere

The same blocks work outside Spec Kit too: in the browser editor, with the
`@wiremark/cli` command line, and through the wiremark agent skill for Claude
Code and other coding agents. See [wiremark.dev](https://wiremark.dev).

## Compatibility checks

Run `node --test` for the flow-discovery regression tests. To also exercise
validation, rendering, diagnostics, cleanup, and CLI discovery against an
installed CLI, set `WIREMARK_TEST_CLI` to its `bin/wiremark.js` file:

```bash
WIREMARK_TEST_CLI=/path/to/node_modules/@wiremark/cli/bin/wiremark.js node --test
```

CI runs the full suite with the published CLI 0.3.0 on Node 18. The extension
archive contains `commands/` and `scripts/`; tests remain in this repository.
After publishing a new extension release, refresh installed extensions with
the latest-release installation command and `--force`. Update any community
catalog entry that pins the previous release archive.

## License

[MIT](LICENSE)
