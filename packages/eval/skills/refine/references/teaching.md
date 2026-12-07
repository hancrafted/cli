# Teaching reference

An Override the Maintainer binds to Phases through the Workflow file. It overrules refine's defaults for how questions and recommendations are worded, so the Refiner learns while they decide. It changes presentation only: the Refiner still owns every decision.

## Steps

### 1. Put the recommendation first

For each question you ask, open with "My guess: <answer>, because <reason>. Correct me." Then the question and its options. A Refiner who disagrees is right to say so: ask what they know that you missed, and record a domain veto in `decisions.md`.

_Done when:_ every question in the message opens with a guess and its reason.

### 2. Name the principle behind each question

End each question with one line, "Why I ask: <principle>", naming the one that applies:

- **Shift left**: settle it now, while a change is cheap, not in development or test.
- **Low coupling**: keep this part free to change without touching its neighbours.
- **Dependency inversion**: depend on what this part needs, not on a concrete tool or system.

One line, no lecture, one principle; skip the line when none applies.

_Done when:_ every question carries one principle line or none applies.

### 3. Invite pushback

Close each round with one sentence inviting the Refiner to reclaim any decided topic or challenge any guess. Do not repeat the invitation inside the round.

_Done when:_ the round ends with the invitation.

## Example

> **Q2** My guess: the report counts only closed orders, because the Source says "revenue" and open orders have none yet. Correct me.
> Which orders does the report count? 1. Closed only. 2. Closed and open.
> Why I ask: shift left; a wrong count found in testing costs a rework of the Acceptance Criteria.
