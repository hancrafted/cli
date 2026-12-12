---
type: decision-record
title: Phases are ports fed by Briefs
status: accepted
---

# Phases are ports fed by Briefs

`/refine` must run vanilla infrastructure skills (`/grilling`, `/interview-me`) in any repo and let each piece be evaluated alone. So each of the four Phases is a port that the Workflow file binds to skills or to a refine reference, and every Phase reads one input, its Brief. Terms: [Refine glossary](../../../skills/refine/GLOSSARY.md).

## Decisions

1. **Four Phases after a Source step.** Calibration, Intent, Explore, Spec. The Source step fetches a ticket key through the Tracker contract, or takes an idea, into `source.md`.
2. **A Phase binds `skills:` or `reference:`.** Defaults: Calibration → `reference: mental-model`, Intent → `skills: [interview-me]`, Explore → `skills: [grilling, grill-with-docs]`, Spec → `reference: spec`. With several candidates the agent picks by need and says why (rib/application: `/grilling`, having no glossary or decision records yet).
3. **The Brief is the only seam.** `<session>/<phase>.brief.md` carries the run's facts (intent, Calibration profile, scope, Retrieval locations) and names the contract files that apply; durable project facts stay in the project's domain home (`docs/agents/`).
4. **Invocability is read every run.** Refine reads the bound skill's own `disable-model-invocation`; when set, it prints a copy-paste prompt naming the Brief and waits. No stored flag.
5. **Calibration starts as a reference.** `references/mental-model.md`, extracted to a `/mental-model` skill later by a one-line Workflow file change.

## Considered options

- **Contract files only.** Rejected: run facts (intent, calibration) have no durable home.
- **Rewrite the infrastructure skills** (v1's 15 KB `/grilling` override). Rejected: hijacks `/grilling` for everyone, unmaintainable, unevaluable.
- **Store invocability at setup.** Rejected: an upstream bump flips it silently.

## Consequences

- A Phase is evaluated by feeding it a fixed Brief.
- Swapping a skill is a Workflow file edit; the skill text never changes.
- In the default setup two Phases may need the Refiner to type a command.
