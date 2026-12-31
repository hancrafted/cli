---
title: What was examined across the repository
description: How this repository was designed, cut down and tried out, by date. Open it for the reason behind an old choice.
type: index
---

# What was examined across the repository

A report describes the repository on its date. The ADRs, the product documents and the code say what holds today.

The history was rewritten once. [`history-rewrite-map.txt`](history-rewrite-map.txt) gives the new id of a commit that an
old note names.

<!-- indexes:start -->

- [What the first Acceptance suites hold and leave open](acceptance-suites.md) - The bugs found while nine Acceptance suites recorded today's behaviour, the behaviour that no suite covers, and the points that the Maintainer decides. Open it before you change an approved case or write a test for a gap. (date: 2026-12-31)
- [The architecture arena](architecture-arena/index.md) - The three designs that competed in December 2026 before this repository was built, and the verdict. Open it to see why another design was rejected.
- [Coverage of the architecture sketch](architecture-sketch-coverage.md) - Where each statement of the architecture sketch lives today, which ones have no home yet, and the proposals that would give them one. Open it before you decide on a proposal or delete the sketch. (date: 2026-12-28)
- [Architecture sketch of the monorepo](architecture-sketch.md) - The design that this repository was built from, with later changes and who accepted them in section 8. It is history: the ADRs and the code say what holds. Read it for a reason that no ADR gives. (date: 2026-12-27)
- [Rehearsal of an update on a real project](dogfood-rehearsal.md) - How `hancrafted update` and a fresh copy of the refine evals went on a clone of refine-dogfood: every exit code, the conflicts and their flags, and the defects found. (date: 2026-12-15)
- [Review of the foundation documents before their signature](foundation-review-pass-1.md) - What four independent reviewers found in the draft visions, the principles and AGENTS.md, which findings survived an attempt to refute them, and what the Maintainer decides. Open it for the reason behind a changed tenet, or for the leads of pass 2. (date: 2026-12-29)
- [Conformance review against the signed foundation documents](foundation-review-pass-2.md) - Where ADRs, instructions and code differ from the signed foundation documents, which findings survived a challenge or a test, and ten refactor goals that need a decision of the Maintainer. Open it before you plan the refactoring or question an ADR verdict. (date: 2026-12-30)
- [Proposed ADR texts of the refactoring](refactoring-adr-texts.md) - The new and changed ADR sentences that the refactoring of ticket 98 needs, the points that nobody decided yet, and the approved cases that change. Open it before you approve the texts or start a Story. (date: 2026-12-31)
- [The contract of the new project config](refactoring-config-contract.md) - The keys, types, defaults and rules of `hancrafted.config.yaml`, and where each key of today goes. Open it before you write code or a case that reads the new config. (date: 2026-12-31)
- [What the models did in the conformance review](review-model-comparison.md) - How five models performed as reviewers and challengers in pass 2 of ticket 98, by findings that hold, false claims, citations, control sentences, cost and repeatability. Open it before you choose models for the next review of this repository. (date: 2026-12-30)
- [Subtraction audit of the three imported packages](subtraction-audit.md) - What was kept, cut or merged when the markdown command, the harness installer and the eval harness became one repository, with the evidence for each part. Read it when you wonder why something is gone. (date: 2026-12-12)

<!-- indexes:end -->
