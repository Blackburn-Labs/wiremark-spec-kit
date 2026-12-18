---
description: "Write wiremark wireframes for each screen of the feature into spec.md"
---

# speckit.wiremark.generate

Sketch the feature's screens as **wiremark** wireframes: plain-text,
low-fidelity UI outlines written in fenced ` ```wireframe ` blocks **inside
`spec.md` itself**. Because they are text in the spec, they are versioned
with it in git, show up as readable diffs in pull requests, and are read by
`__SPECKIT_COMMAND_PLAN__`, `__SPECKIT_COMMAND_TASKS__` and `__SPECKIT_COMMAND_IMPLEMENT__` like the rest of
the spec, with no separate files to keep in sync.

## User Input

```text
$ARGUMENTS
```

Accepts, in any combination:

- A feature (`001-user-auth` or `001`); with none, use the current feature.
- `--screens "<list>"` to sketch only the named screens.
- `--preset mobile|portrait|landscape` to force one screen size.
- Free-text guidance (e.g. "mobile first", "admin and customer views").

## Steps

### 1. Find the feature

Run from the repository root and parse the JSON for `FEATURE_DIR` and
`FEATURE_SPEC`:

- bash: `.specify/scripts/bash/check-prerequisites.sh --json --paths-only`
- PowerShell: `.specify/scripts/powershell/check-prerequisites.ps1 -Json -PathsOnly`

If a feature was named in the input, use `specs/<feature>/spec.md` instead.
Stop with a clear message if `spec.md` does not exist: run `__SPECKIT_COMMAND_SPECIFY__`
first.

### 2. Load configuration

Read `.specify/extensions/wiremark/wiremark-config.yml` if it exists.
Defaults: section heading `Wireframes`, preset `auto`, previews in
`specs/{feature}/wireframes`, theme `light`.

### 3. Learn the syntax (do not skip)

Wiremark has its own component vocabulary. **Do not guess component or
property names**, even ones that look like familiar UI libraries.

- If a `wiremark` skill is available to you, use it (and its `reference.md`).
- Otherwise fetch the agent guide: <https://docs.wiremark.dev/wiremark-llm.md>

### 4. Decide whether the feature has a UI

Read `spec.md`. If the feature has no user-facing screens (an API, a job, a
migration), say so in one line, write nothing, and stop.

### 5. Create or update?

- **No `## Wireframes` section yet** (configured heading): **create mode**.
  Follow steps 6 and 7.
- **The section exists**: **update mode**. Skip to step 8. Never regenerate
  an existing section from scratch: people review wireframe changes as git
  diffs, and rewriting unchanged blocks hides the real change and destroys
  hand edits.

### 6. Plan the screens (create mode)

From the user stories, acceptance scenarios and functional requirements,
list the distinct screens (and important states, such as empty, error or
confirmation, when the spec calls them out). For each screen note:

- a short kebab-case id (`login`, `order-detail`)
- which user stories (`US1`) and requirements (`FR-001`) it serves
- where its actions lead (other screen ids)

Sketch only what the spec describes. Do not invent features, fields or
navigation. If the spec leaves something about a screen open, add a
`[NEEDS CLARIFICATION: ...]` line in the prose above that block instead of
guessing.

Group the screens into **flows** only when the spec clearly describes separate
roles or journeys (e.g. customers and administrators). Most features are one
flow: then use no subheadings at all.

### 7. Write the wireframes (create mode)

Add a `## Wireframes` section to `spec.md` (use the configured heading),
placed **after `## User Scenarios & Testing` and before `## Requirements`**.
Change nothing else in the spec.

For each screen write one bold line and one block:

````markdown
## Wireframes

**Sign in** (`#login`): US1; FR-001, FR-002

```wireframe
Wireframe #login mobile
  Stack column gap=2
    Typography h4 "Sign in"
    TextField "Email"
    TextField "Password"
    Button "Sign in" contained to=#dashboard
```
````

With several flows, put each flow's screens under a `### <Name> flow`
subheading inside the section (e.g. `### Customers flow`, `### Admin flow`).
Write a screen shared by several flows (such as sign-in) **once**, under the
flow it belongs to most; links from other flows pull it into their charts
automatically.

Rules:

- One `Wireframe #<id>` frame per block; ids are kebab-case and unique within
  the spec.
- Wire every navigation the spec describes with `to=#<id>` to the target
  screen's frame. Links drive the flow charts and the checks, so a missing
  link is a missing arrow. When the spec describes several outcomes for one
  action, use a comma-separated list such as `to=#members,#admins` (CLI 0.3.0+).
  Each destination gets a flow arrow; clicking the action follows the first
  target. Describe any routing conditions in the spec prose.
- Choose the preset per screen when the config says `auto`: `mobile` for
  phone-first flows, no preset (desktop) for dashboards and admin tools.
- Stay low fidelity: structure, labels and actions, using the spec's own
  wording for labels. No colors, branding or pixel tuning.

Then go to step 9.

### 8. Update the wireframes (update mode)

Compare the spec as it is now with the existing wireframes, and make the
**smallest set of edits** that brings them back in line:

1. List what is out of step: stories, scenarios or requirements with no
   screen; screens or elements that show something the spec no longer says;
   labels whose wording the spec changed; navigation the spec now describes
   differently. If the input names specific screens or changes, limit the
   work to those.
2. If nothing is out of step, say "Wireframes are up to date with the spec",
   change nothing, and stop.
3. Edit only the affected lines of the affected blocks, and update their
   bold lines' story/requirement tags when coverage changed. Add a new
   screen's block next to related screens, in the right flow subheading.
4. Leave every other block **exactly as it is, byte for byte**, including
   ones that look hand-edited, oddly formatted or not how you would have
   written them. Do not reformat, reorder, rename or "improve" them.
5. Never delete a screen or a flow subheading on your own. If the spec no
   longer needs one, list it at the end and ask whether to remove it.
6. If the section has a `> **Status:** Signed off ...` line and you changed
   anything, replace it with
   `> **Status:** Changed since sign-off on YYYY-MM-DD; review again.`
   (keeping the original date).

### 9. Validate, and fix until clean

Run:

```bash
node .specify/extensions/wiremark/scripts/render.mjs <FEATURE_SPEC> --check --heading "<heading>"
```

It reports problems as `spec.md:<line>: #<id>: <message>`. Fix every
`error` in `spec.md` and run it again until it exits 0. Fix warnings too
unless they are intended. If Node.js is not installed, tell the user the
wireframes were not validated and how to install it; do not skip silently.

When fixing errors in update mode, touch only the blocks you changed or that
the script reports.

### 10. Report

- **Create mode:** the screens written (id, preset, stories covered), the
  flows if there are several, and any `NEEDS CLARIFICATION` items.
- **Update mode:** each change in plain words ("#checkout: added a Cancel
  button for FR-012"), the blocks left untouched, and any screens you
  suggest removing.

Then the next steps:

- `__SPECKIT_COMMAND_WIREMARK_RENDER__` to see SVG previews
- `__SPECKIT_COMMAND_WIREMARK_REVIEW__` to check coverage and sign off before
  `__SPECKIT_COMMAND_PLAN__`
