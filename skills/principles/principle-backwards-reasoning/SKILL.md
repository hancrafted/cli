---
name: principle-backwards-reasoning
description: >-
  Use when creating or reviewing a plan, translating an outcome into
  prerequisites, sequencing work, or identifying opportunities for parallel
  execution. Check whether every planned task contributes to the outcome
  and whether all tasks together would achieve it. Revisit apparent
  dependencies when independent work is waiting. Plan backwards from
  success and execute forwards as prerequisites become available.
user-invocable: false
---

# PRIN02_backwards-reasoning

## Problem

A team can finish every planned task and still miss the
goal. A list of steps can also make independent work look as if it must
happen in sequence.

## Solution

Plan backwards from the desired outcome to identify its
prerequisites. Execute forwards, starting with tasks whose prerequisites
are already met.

## Invariants

1. Every planned task links to a stated outcome, directly or through
   the tasks it enables.
2. Every acceptance criterion for the outcome links to at least one
   planned task.
3. Every declared dependency names the prerequisite and the task
   that needs it.

## Behaviour

1. State what success looks like independently of any proposed solution.
   If the goal is unclear, identify what you need to learn and use
   PRIN01_shift-left to investigate.
2. **Planning.** For each required result, ask what must already be true
   to achieve it. Repeat for each missing prerequisite until you reach
   a task you can start or a dependency outside your control.
3. **Necessity.** For each task, ask what would go unmet if you removed
   it. Drop tasks that make no difference to the outcome.
4. **Sufficiency.** Assume every task succeeds. Could the outcome still
   fail? Account for any missing work or untested assumptions.
5. **Independence.** Before making one task wait for another, identify
   what it needs from the other. Keep independent tasks free to run in
   parallel, even if you choose to execute them one at a time.
6. **Execution.** Start with tasks that have no unmet prerequisites.
   As each result becomes available, check which tasks it enables.
