---
type: agent-guide
generated:
  by: refine@<version>
  at: <YYYY-MM-DD>
---

<!-- Seed for docs/agents/skill-home/refine/AGENTS.md. Project setup copies it, fills the placeholders and sets `generated.by` to the installed refine version. -->

# Refine

The skill home of `/refine`: the project's answers to its setup, written by Project setup and read by every Session. Read this file, not the skill, to use the home. Every path a file here names resolves relative to this folder, except `assets/` Template paths, which resolve in the installed skill.

- `workflow.yml`: the Workflow file, committed. Per Phase its `skills:` or `reference:` and an optional Override, the model tiers, recommendations, Teaching parts, the artifact language, the grilling format, the Retrieval locations, Concern routing, the base branch and the review rubric. Owned by the Maintainer.
- `TEMPLATE-MAP.md`: the Template map, committed. Front matter `type: template-map`, `stale_after` (six months after the last write). A Workflows section (signals, extra Must-haves) and a Ticket types section (Template path, tracker issue type, parent rule, `Serves:`).
- `overrides/`: optional, committed. All project prose: one Override file per Phase that needs one, and `grilling-format.md`, which extends refine's default round format and wins only where it differs. Owned by the Maintainer.
- `templates/`: optional, committed. The project's own Templates, carrying `<!-- Must-have. ... -->` markers; the Template map names them.
- `local/`: the Refiner's own files, gitignored, written by User setup. Only these are read; anything else here is ignored. A Session in a linked git worktree reads each file the worktree lacks from the main checkout's `local/`, and saves there.
  - `local/calibration.md`: the Calibration profile the Refiner accepted as their default. Front matter `type: calibration`, `stale_after` (three months after the last write), `refine` (the refine version that saved it) and `questions` (a hash per Calibration question, written by `scripts/profile.sh record`); a stale profile is reviewed with the Refiner before use.
  - `local/grilling-format.md`: optional. Rules the Refiner adds to the grilling format. It may only add rules that do not conflict with the project's.

Session state is not here: it lives in `.scratch/refine/<key>-<slug>/` (`<date>-<slug>` for an idea), gitignored. The project's tracker steps live in `docs/agents/issue-tracker.md`, owned by its own setup.

Names: lowercase, hyphenated; one file per concern; no other files in this folder.

`generated.by` is the version of refine that last ran setup here; the Maintainer migrates this home with `/refine migrate` when it differs.
