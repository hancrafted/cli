---
name: principle-independent-verification
description: >-
  Use when assigning a reviewer, deciding who can accept a plan, deliverable
  or verification method, or assessing whether a producer's own checks are
  sufficient for acceptance. Apply when a second opinion may repeat the
  original assumptions or when deciding whether an existing mechanical
  check can establish a claim without another reviewer.
user-invocable: false
---

# PRIN07_independent-verification

## Problem

Participants can overlook their own mistakes because they
share the assumptions that produced them. Repeating the same reasoning
can reinforce an incorrect conclusion.

## Solution

Require participants to verify their own work, but establish
acceptance independently of its producer. Prefer evidence and methods
that reduce the chance of repeating the same mistake.

## Invariants

1. Each submitted result identifies its producers and their verification evidence.
2. Each accepted claim references an independent assessment or the result
   of a mechanical check.
3. For claims accepted by judgment, the accepting reviewer is not one
   of the producers of the work under review.
4. Each mechanical check used for acceptance references its validation evidence.

## Behaviour

1. **Self-verification.** Check your own plan, work or verification method
   before handing it over. Distinguish readiness for review from acceptance.
2. **Mechanical acceptance.** Rely on a trusted check for the obligations
   it establishes. Running it yourself is sufficient when its criteria
   and effectiveness have already been independently validated.
3. **Independent judgment.** Where judgment is necessary, have another
   authorised person or agent assess the work. A second pass by the
   producer is still self-verification.
4. **Independent assessment.** Start with the requirement and underlying
   evidence. Form a conclusion before comparing it with the producer's
   reasoning, so their interpretation does not determine yours.
5. **Shared assumptions.** Identify how both assessments could make the
   same mistake. Where that risk matters, test the assumption against
   a different source or method.
6. **Unresolved claims.** If independent assessment is unavailable or
   the evidence conflicts, leave the claim unaccepted. State what would
   resolve it and continue work that does not depend on acceptance.
