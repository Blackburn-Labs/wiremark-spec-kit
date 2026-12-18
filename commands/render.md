---
description: "Validate the wireframes in spec.md and render them to SVG previews and flow charts"
---

# speckit.wiremark.render

Render the ` ```wireframe ` blocks in the feature's `spec.md` to hand-drawn
SVG previews: one image per screen, plus flow charts that show which screen
leads to which.

## User Input

```text
$ARGUMENTS
```

Accepts a feature (`001-user-auth` or `001`; default: the current feature),
`--theme light|dark`, `--flow-direction LR|TD`, `--no-flow`, and `--check`
to validate without writing files.

## Steps

1. **Find the feature.** Run
   `.specify/scripts/bash/check-prerequisites.sh --json --paths-only`
   (PowerShell: `.specify/scripts/powershell/check-prerequisites.ps1 -Json -PathsOnly`)
   for `FEATURE_DIR` and `FEATURE_SPEC`, unless a feature was named.

2. **Load configuration** from `.specify/extensions/wiremark/wiremark-config.yml`
   if present (defaults in brackets): `wireframes.heading` [`Wireframes`],
   `render.out_dir` [`specs/{feature}/wireframes`, with `{feature}` replaced
   by the feature directory name], `render.theme` [`light`], `render.flow`
   [`true`], `render.flow_direction` [`LR`]. Options in the input win.

3. **Render:**

   ```bash
   node .specify/extensions/wiremark/scripts/render.mjs <FEATURE_SPEC> --out-dir <out_dir> \
     --heading "<heading>" --theme <theme> --flow-direction <flow_direction>
   ```

   Add `--no-flow` when `render.flow` is false. Use `--check` instead of
   `--out-dir` when the user asked only to validate. The script uses a
   `wiremark` CLI on the PATH, or falls back to `npx --yes @wiremark/cli`; it
   needs Node.js 18+. Use CLI 0.3.0+ for branching navigation and nested
   `TableCell` content; upgrade an older globally installed CLI first.

4. **Report** the files it printed:

   - `screen.01.<id>.svg`, `screen.02.<id>.svg`, ... one per screen, numbered
     in the order the spec lists them.
   - `screens.flow.svg`: every screen as one flow chart, with arrows for the
     `to=` / `href=` links, including every comma-separated destination. When the wireframes section has `### <Name> flow`
     subheadings, there is one chart per flow instead:
     `screens.flow.<name>.svg`. A screen shared between flows (such as
     sign-in) appears in each flow that links to it.

   Files from an earlier render that no longer apply (a renamed or removed
   screen, or a render that failed this time) are deleted; files the script
   did not write are left alone. If it reported errors
   (`spec.md:<line>: #<id>: ...`), list them and offer to fix them in
   `spec.md`, but do not change the spec unless the user agrees.

The SVGs are derived from `spec.md`, which stays the source of truth. Teams
can commit them (so pull requests show images) or add the folder to
`.gitignore`.
