# Changelog

## 0.1.1 (2026-12-18)

- Include every `to=` / `href=` destination in grouped flows, including later comma-separated targets, bare ids, and quoted reference values.
- Ignore navigation-like text in labels and comments when discovering shared screens.
- Verify compatibility with published CLI 0.3.0, covering branching navigation, nested TableCells, source-located diagnostics, and existing rendering/cleanup behavior.
- Clarify generation, checking, and review guidance for branching links, and document global CLI upgrades.
- Add automated compatibility checks on Node 18 and update the release checkout action to its Node 24 runtime version.

## 0.1.0 (2026-12-11)

- `/speckit.wiremark.generate` writes one wireframe per screen into a
  `## Wireframes` section of `spec.md`, or, when the section exists, updates
  only the screens the spec change affects.
- `/speckit.wiremark.check`: quick validation and coverage gate before planning.
- `/speckit.wiremark.render`: per-screen previews (`screen.NN.<id>.svg`) and
  flow charts (`screens.flow.svg`, or `screens.flow.<name>.svg` per
  `### <Name> flow` subheading); stale previews are cleaned up.
- `/speckit.wiremark.review`: full review, git diff summary and sign-off.
- Automatic hooks: `after_specify` and `after_clarify` (generate),
  `before_plan` (check).
- Each GitHub release carries `wiremark-spec-kit.zip`, installable from a
  pinned or a `releases/latest` URL.
