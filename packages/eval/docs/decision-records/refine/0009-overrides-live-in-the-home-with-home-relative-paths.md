---
type: decision-record
title: Overrides live in the home, with home-relative paths
status: accepted
---

# Overrides live in the home, with home-relative paths

The Maintainer approved this on 2026-12-08, in the refine Session for epic #141. It supersedes item 3 of `docs/decision-records/refine/0002-overrides-are-prose-with-fixed-precedence.md`. rib's grilling format pointed into the installed skill (`.claude/skills/refine/references/grilling-format.md`), and its Overrides pointed out of their folder to the grilling format, so moving either broke the other. Terms: [Refine glossary](../../../skills/refine/GLOSSARY.md).

## Decisions

1. **One folder.** All project prose lives under the skill home's `overrides/`, the grilling format included; project Templates under `templates/`.
2. **Home-relative paths.** Every path in `workflow.yml` and the Template map resolves relative to the home; only `assets/` Template paths resolve in the installed skill.
3. **The project grilling format extends.** `grilling_format:` names it; refine follows the default and the project file, and the project file wins only where they differ. A Refiner's `local/grilling-format.md` may only add rules.
4. **Checked.** `scripts/paths.sh` fails on an unresolved path and on any home file outside `local/` that names `.claude/skills/` or `.agents/skills/`.
5. **Teaching is a setting, not an Override path.** `teaching:` selects named parts of the Teaching reference.

## Considered options

- **Repo-relative paths.** Rejected: a home move rewrites every path.
- **A project format that replaces the default.** Rejected: it has to copy or point into the default, which is how rib came to reference the installed skill.

## Consequences

- Home migration rewrites 0.2.0 paths into the old home as home-relative ones.
- A refine upgrade changes the default format under every project; the project file restates only what differs.
