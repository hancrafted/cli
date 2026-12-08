---
type: decision-record
title: Explore defaults to /grilling; glossary and decision records are read only
status: accepted
---

# Explore defaults to /grilling; glossary and decision records are read only

The Refiner approved this on 2026-12-08, in the refine Session for epic #150. It amends item 2 of `docs/decision-records/refine/0001-phases-are-ports-fed-by-briefs.md` (Explore's default binding) and supersedes the glossary proposal in item 3 of `docs/decision-records/refine/0006-calibration-shapes-wording-role-routing-is-explicit.md`. `/grill-with-docs` writes glossary terms and decision records as it grills; that state piles up, and Explore nudged toward it three times in one Session. Terms: [Refine glossary](../../../skills/refine/GLOSSARY.md).

## Decisions

1. **Explore binds `[grilling]`.** In `assets/workflow.yml` and this repo's home. A project may bind `/grill-with-docs` in its own `workflow.yml`; refine never recommends it.
2. **Read only.** A Session reads the glossary and decision records only when `workflow.yml` names them as Retrieval locations, and never proposes or writes changes to them.
3. **A domain veto** still goes to `decisions.md`, and nowhere else.

## Considered options

- **Suggest `/grill-with-docs` when domain modelling exists.** Rejected: the Refiner wants the stateless default even then.

## Consequences

- Glossary upkeep belongs to the Maintainer and the domain-modelling skills, outside refine.
