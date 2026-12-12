---
type: decision-record
title: Overrides are prose with a fixed precedence
status: accepted
---

# Overrides are prose with a fixed precedence

Behaviour such as teaching is not mechanical, so naming it with settings or modes only adds maintenance and drift. Each Phase in the Workflow file may carry an Override (a prompt or one reference file) that may overrule refine's defaults. Terms: [Refine glossary](../../../skills/refine/GLOSSARY.md).

## Decisions

1. **Precedence:** vanilla skill < refine core < the Refiner's local files < Workflow file.
2. **Local files are limited** to the Calibration profile and the grilling format; anything else in `docs/refine/local/` is ignored.
3. **The grilling format has a default and a project override.** Refine ships `references/grilling-format.md`. When `docs/refine/grilling-format.md` exists (a fixed path, no Workflow file key), it replaces the default. A Refiner's `docs/refine/local/grilling-format.md` may only add rules that do not conflict with the project file.
4. **Teaching is a shipped Override.** `references/teaching.md`: the recommendation after the options framed as "correct me", pushback invited, a last line naming the principle (shift left, low coupling, dependency inversion). Setup offers to point Phases at it; vanilla stays the default.
5. **Tracker matters live in the Tracker contract.** Labels, test sessions and feedback commands are not Overrides; the Workflow file has no top-level Override.

## Considered options

- **A closed settings list per Phase, with modes as presets.** Rejected by the Maintainer: words-as-knobs drift from the prose they stand for.
- **Teaching in the core.** Rejected: vanilla first is the top tradeoff.

## Consequences

- An Override is evaluated by running the same Brief with and without it.
- Overrides are free text, so only review and the Refiner catch a bad one.
