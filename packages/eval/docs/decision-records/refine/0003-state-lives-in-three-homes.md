---
type: decision-record
title: State lives in three homes, set up twice
status: accepted
---

# State lives in three homes, set up twice

Refine keeps its core in `hancrafted/skills` and every project fact in the destination repo. Refiners on Windows laptops without admin rights must never meet Node, npx or git. Terms: [Refine glossary](../../../skills/refine/GLOSSARY.md).

## Decisions

1. **Project home `docs/refine/`** (committed, SKL-003 skill home): `README.md` with `generated.by`, `workflow.yml`, `TEMPLATE-MAP.md`.
2. **User home `docs/refine/local/`** (gitignored): the saved Calibration profile and grilling format. Saving the profile is offered after the first published ticket; later Sessions ask "still right?"; it carries `stale_after`.
3. **Session folder `.scratch/refine/<key>-<slug>/`** (`<date>-<slug>` for an idea; Matt Pocock's `.scratch/` convention): `source.md`, `calibration.md`, `intent.md`, `explore.md`, `spec.md`, `published.md`, Briefs and the append-only `decisions.md`.
4. **The Phase is read from the files.** `scripts/phase.sh` prints the Phase and next step from what the Session folder holds; no state file.
5. **Project setup** by the Maintainer, once: writes `docs/refine/`, the `.gitignore` entries, `*.sh text eol=lf` in `.gitattributes`, `docs/agents/README.md` when missing (listing only what refine reads), and installs bound skills as full copies in `.agents/skills/` and `.claude/skills/` (no symlinks). May use Node.
6. **User setup** on a Refiner's first Session: bash only, creates `docs/refine/local/`.

## Considered options

- **`.tmp/`, or `.scratch/` only when present.** Rejected: one fixed convention readers need not look up.
- **A `state.yml`.** Rejected: a second source of truth.
- **One setup for whoever starts first.** Rejected: puts installs in front of Refiners.

## Consequences

- Resume is a deterministic test: given these files, `phase.sh` prints this Phase.
- Project setup lands as a reviewable PR.
