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
