---
type: vision
name: principles.md
description: Read before starting work. Each principle links to the skill that explains how to apply it.
status: draft
---

# Principles for human and agent collaboration

**Raise the floor on trust.** Anyone who accepts a result should know
what they can rely on, regardless of who did the work. Participants can
choose how to meet an obligation. They cannot waive it.

**Invariants** state what a mechanical check can establish. **Behaviour**
states how participants must exercise judgment. Both are obligations.
If the evidence falls short, say what remains unverified. Do not accept
the result until it meets the standard. Where judgment is necessary,
verify who made the decision, which criteria they used, and what evidence
they considered. A record of the decision cannot replace that judgment.

## PRIN01_shift-left

**Problem.** The later we discover a false assumption, missing dependency,
unresolved decision, or defect, the more work we risk invalidating. Agents
can compound the cost by building on each other's unverified results.

**Solution.** Actively seek out and reduce uncertainty as early as possible.
Define how to test each acceptance criterion as part of the specification.

[principle-shift-left](../../skills/principles/principle-shift-left/SKILL.md)

## PRIN02_backwards-reasoning

**Problem.** A team can finish every planned task and still miss the
goal. A list of steps can also make independent work look as if it must
happen in sequence.

**Solution.** Plan backwards from the desired outcome to identify its
prerequisites. Execute forwards, starting with tasks whose prerequisites
are already met.

[principle-backwards-reasoning](../../skills/principles/principle-backwards-reasoning/SKILL.md)

## PRIN03_problem-decomposition

**Problem.** Large tasks demand more context, make mistakes harder to
isolate, and increase the cost of starting over. Excessive decomposition
replaces complexity with coordination overhead.

**Solution.** Divide work into tasks that participants can understand,
execute, and verify independently. Stop when further decomposition no
longer reduces the overall complexity of the work.

[principle-problem-decomposition](../../skills/principles/principle-problem-decomposition/SKILL.md)

## PRIN04_identify-seams

**Problem.** A poorly placed split forces participants to coordinate changes
and understand each other's internal decisions. The resulting dependencies
limit independent execution and increase the cost of change.

**Solution.** Identify seams where responsibilities can be separated through
a simple, verifiable contract. Keep knowledge and decisions local to the
responsibility that owns them.

[principle-identify-seams](../../skills/principles/principle-identify-seams/SKILL.md)

## PRIN05_design-by-contract

**Problem.** Two participants can each finish their work and still produce
incompatible results. They may have assumed different things about what
one would deliver and the other would accept.

**Solution.** Agree on what each side will deliver and how the other
can assess it. Express contractual obligations in a mechanically
verifiable form wherever possible, preserving judgment where necessary.

[principle-design-by-contract](../../skills/principles/principle-design-by-contract/SKILL.md)

## PRIN06_verification-by-design

**Problem.** A correct-looking result can come from a flawed process,
and a passing check can give false confidence. Participants may rely
on claims that the evidence does not support.

**Solution.** Design verification alongside the work. Show what evidence
supports each claim and how the verifier distinguishes success from failure.

[principle-verification-by-design](../../skills/principles/principle-verification-by-design/SKILL.md)

## PRIN07_independent-verification

**Problem.** Participants can overlook their own mistakes because they
share the assumptions that produced them. Repeating the same reasoning
can reinforce an incorrect conclusion.

**Solution.** Require participants to verify their own work, but establish
acceptance independently of its producer. Prefer evidence and methods
that reduce the chance of repeating the same mistake.

[principle-independent-verification](../../skills/principles/principle-independent-verification/SKILL.md)

## PRIN08_traceability-by-design

**Problem.** When work passes between participants, the origins of a result
and the decisions that shaped it can become unclear. A mistake can propagate
without anyone knowing which other results it affects.

**Solution.** Design work so an independent participant can trace a result
back to its sources, decisions and verification evidence. Make it possible
to identify which subsequent results depend on it.

[principle-traceability-by-design](../../skills/principles/principle-traceability-by-design/SKILL.md)

## PRIN09_make-work-recoverable

**Problem.** Work can stop unexpectedly, and the original participant or
execution context may become unavailable. Starting over can duplicate
changes, invalidate completed work or lose important decisions.

**Solution.** Design work so another participant can determine its current
state and safely resume, repeat or abandon it. Make recovery independent
of the original participant's memory.

[principle-make-work-recoverable](../../skills/principles/principle-make-work-recoverable/SKILL.md)

## PRIN10_encode-lessons-in-structure

**Problem.** When lessons depend on individual memory, the next participant
can repeat a known mistake or spend time rediscovering what works.

**Solution.** Build lessons into how participants perform and verify work.
Make known failures easier to prevent or detect and proven practices
easier to repeat.

[principle-encode-lessons-in-structure](../../skills/principles/principle-encode-lessons-in-structure/SKILL.md)
