---
description: "Quick pre-planning check that the spec's wireframes are valid and cover the spec"
---

# speckit.wiremark.check

A fast gate that runs before planning. It is silent when there is nothing to
check, says one line when all is well, and only stops for the user when the
wireframes are broken or out of step with the spec. It never edits files and
never asks for sign-off (that is `__SPECKIT_COMMAND_WIREMARK_REVIEW__`).

## User Input

```text
$ARGUMENTS
```

Accepts a feature (`001-user-auth` or `001`; default: the current feature).

## Steps

### 1. Find the feature

Run `.specify/scripts/bash/check-prerequisites.sh --json --paths-only`
(PowerShell: `.specify/scripts/powershell/check-prerequisites.ps1 -Json -PathsOnly`)
for `FEATURE_SPEC`, unless a feature was named. Read the configured heading from
`.specify/extensions/wiremark/wiremark-config.yml` (`wireframes.heading`,
default `Wireframes`).

### 2. Nothing to check?

If `spec.md` has no ` ```wireframe ` blocks, output nothing about wireframes
and finish, so the calling command continues as if this check were not there.

### 3. Validate

```bash
node .specify/extensions/wiremark/scripts/render.mjs <FEATURE_SPEC> --check --heading "<heading>"
```

Each `error` line (`spec.md:<line>: #<id>: ...`) is a blocking finding.

### 4. Compare with the spec (read only, keep it quick)

Blocking findings:

- A user story that describes something the user sees or does has no screen.
- Any destination in `to=` or `href=` points at a frame that does not exist.
  Check every comma-separated target, including later targets in
  `to=#members,#admins`; targets may also omit the `#` prefix.

Non-blocking notes (mention, do not stop):

- A functional requirement about the UI appears on no screen.
- A screen nothing links to, other than the first screen of a flow.
- A screen with no way onward or back (a dead end), unless the spec intends it.

If you need the syntax to read the blocks, use the `wiremark` skill if one is
available, otherwise <https://docs.wiremark.dev/wiremark-llm.md>.

### 5. Report

- **No blocking findings:** print one line, e.g.
  `Wireframes: 6 screens, 2 flows, all valid.` followed by any notes as a short
  list, and finish so the calling command continues.
- **Blocking findings:** list them with their `spec.md` line numbers and ask:

  > The wireframes do not match the spec yet. Fix them first (I can update
  > them with __SPECKIT_COMMAND_WIREMARK_GENERATE__), or continue anyway?

  Wait for the answer. If the user wants to continue, finish so the calling
  command proceeds.
