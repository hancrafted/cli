---
type: vision
title: Collaboration Principles
description: The principles for working together so that a result can be trusted, each with the moment to apply it.
verified:
  - { by: human:hancrafted, at: 2026-12-30T10:18:03Z }
stale_after: 2027-02-01T00:00:00Z
---

# Collaboration Principles

**Raise the floor on trust.** Anyone who accepts a result should know what they can rely on, regardless of who did the work. Participants can choose how to meet an obligation. They cannot waive it.

**Invariants** state what a mechanical check can establish. **Behaviour** states how participants must exercise judgment. Both are obligations. If the evidence falls short, say what remains unverified. Do not accept the result until it meets the standard. Where judgment is necessary, verify who made the decision, which criteria they used, and what evidence they considered. A record of the decision cannot replace that judgment.

Each principle is a skill. Apply it when its description matches the task. If the agent harness cannot load it, read `skills/principles/<name>/SKILL.md`.

<!-- principles:start -->

- `principle-backwards-reasoning` - Use when creating or reviewing a plan, translating an outcome into prerequisites, sequencing work, or identifying opportunities for parallel execution. Check whether every planned task contributes to the outcome and whether all tasks together would achieve it. Revisit apparent dependencies when independent work is waiting. Plan backwards from success and execute forwards as prerequisites become available.
- `principle-design-by-contract` - Use when agreeing on what a research brief must establish, setting editorial review criteria, designing an interface, API or schema, or deciding how to verify a handoff. Apply when replacing a participant, diagnosing incompatible results, reconciling conflicting definitions or assessing how a contract change affects existing consumers.
- `principle-encode-lessons-in-structure` - Use when a mistake recurs, a serious failure or near miss reveals a preventable risk, or a proposed fix relies on another reminder. Apply when deciding whether to reuse a successful method, automate repeated work or spare future participants a costly investigation.
- `principle-identify-seams` - Use when choosing where to divide responsibilities, comparing possible handoffs, or revisiting a split that forces participants to coordinate internal changes. Look for shared mutable state, duplicated knowledge, and contracts as complex as the work itself. Choose what belongs together and what each side must know before specifying the contract.
- `principle-independent-verification` - Use when assigning a reviewer, deciding who can accept a plan, deliverable or verification method, or assessing whether a producer's own checks are sufficient for acceptance. Apply when a second opinion may repeat the original assumptions or when deciding whether an existing mechanical check can establish a claim without another reviewer.
- `principle-make-work-recoverable` - Use when planning work that can stop after a change takes effect, handing off unfinished work, resuming after context loss or deciding whether to retry, reverse or abandon a partially completed operation.
- `principle-problem-decomposition` - Use when deciding how large a task should be, preparing work for delegation, or deciding whether to split or combine tasks. Look for work that requires too much context, continuous coordination, or a later task to verify its result. Compare the cost of correcting a failed task with the cost of additional handoffs and duplicated work.
- `principle-shift-left` - Use when defining acceptance tests, investigating feasibility, or deciding whether to proceed with an unverified assumption. Check external dependencies and required decisions before work relies on them. When a missing fact could invalidate the approach, choose a small spike, research task, or prototype that could change the decision. Distinguish uncertainty you can resolve independently from residual risk that requires someone else's authority.
- `principle-traceability-by-design` - Use when deciding what evidence must survive a handoff, preparing a result for independent review, or tracing a disputed outcome to its source. Apply when an input, assumption or decision changes and you need to identify which downstream results require reassessment.
- `principle-verification-by-design` - Use when designing evidence for a claim, choosing a verifier, assessing test coverage, or deciding whether to accept a result. Check that the verifier detects a plausible failure for the expected reason and accepts alternative ways to meet the promise. Distinguish evidence of the outcome from evidence that a step ran.

<!-- principles:end -->
