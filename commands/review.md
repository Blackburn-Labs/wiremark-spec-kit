---
description: "Check wireframes against the spec's stories and requirements, then sign them off"
---

# speckit.wiremark.review

Check that the wireframes in `spec.md` match what the spec asks for, show
the human what changed, and record their sign-off. Once signed off, the
wireframes are part of the spec that `__SPECKIT_COMMAND_PLAN__`, `__SPECKIT_COMMAND_TASKS__` and
`__SPECKIT_COMMAND_IMPLEMENT__` build from.

## User Input

```text
$ARGUMENTS
```

Accepts a feature (`001-user-auth` or `001`; default: the current feature).

## Steps

### 1. Find the feature and load the wireframes

Run `.specify/scripts/bash/check-prerequisites.sh --json --paths-only`
(PowerShell: `.specify/scripts/powershell/check-prerequisites.ps1 -Json -PathsOnly`)
for `FEATURE_SPEC`, unless a feature was named. Read `spec.md` and its
`## Wireframes` section (or the heading set in
`.specify/extensions/wiremark/wiremark-config.yml`).

If there is no such section, or it has no ` ```wireframe ` blocks, say so
and offer `__SPECKIT_COMMAND_WIREMARK_GENERATE__`. Stop.

If you need the syntax to read the blocks, use the `wiremark` skill if one is
available, otherwise <https://docs.wiremark.dev/wiremark-llm.md>.

### 2. Validate

```bash
node .specify/extensions/wiremark/scripts/render.mjs <FEATURE_SPEC> --check --heading "<heading>"
```

Any `error` is a blocking finding.

### 3. Check coverage and consistency

Compare the wireframes with the rest of the spec:

| Check | Finding when |
|-------|--------------|
| Story coverage | A user story with a visible UI has no screen |
| Requirement coverage | A functional requirement about something the user sees or does appears on no screen |
| Invented scope | A screen shows a field, action or screen the spec never mentions |
| Navigation | Any target in `to=` or `href=` (including every comma-separated target) points at no frame; a flow in the acceptance scenarios has no matching `to=` link; a screen nothing links to (other than the entry screen) |
| Wording | Labels contradict the spec's terms (e.g. "Username" where the spec says email) |
| Open questions | A `[NEEDS CLARIFICATION]` near the wireframes is still unresolved |
| Dead ends | A screen with no way onward or back, unless the spec intends it |

Suggest the user open the flow chart (`screens.flow*.svg`, from
`__SPECKIT_COMMAND_WIREMARK_RENDER__`) to see the navigation at a glance.

### 4. Show what changed

If the project is a git repository, run `git diff -- <FEATURE_SPEC>` and
summarize the wireframe changes since the last commit in plain words ("added
a Cancel button to #checkout"). If the wireframes were signed off before,
point out what changed since that sign-off.

### 5. Report

Print a short table: one row per screen with its id, the stories it covers,
and PASS or the findings. Then list blocking findings first, then
suggestions. Offer to fix them; do not edit the spec without the user's go-ahead.

### 6. Sign-off

Only when there are no blocking findings, ask:

> All wireframes pass. Sign them off? Signed-off wireframes become part of
> the spec that __SPECKIT_COMMAND_PLAN__, __SPECKIT_COMMAND_TASKS__ and __SPECKIT_COMMAND_IMPLEMENT__ follow.

On a yes, put this line directly under the `## Wireframes` heading,
replacing any earlier status line:

```markdown
> **Status:** Signed off YYYY-MM-DD. The screens, fields, actions and navigation below are requirements; layout details are illustrative.
```

Suggest committing `spec.md` so the signed-off wireframes are recorded in
git history alongside the spec.
