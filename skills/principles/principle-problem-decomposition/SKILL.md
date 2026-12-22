---
name: principle-problem-decomposition
description: >-
  Use when deciding how large a task should be, preparing work for
  delegation, or deciding whether to split or combine tasks. Look for work
  that requires too much context, continuous coordination, or a later task
  to verify its result. Compare the cost of correcting a failed task with
  the cost of additional handoffs and duplicated work.
user-invocable: false
---

# PRIN03_problem-decomposition

## Problem

Large tasks demand more context, make mistakes harder to
isolate, and increase the cost of starting over. Excessive decomposition
replaces complexity with coordination overhead.

## Solution

Divide work into tasks that participants can understand,
execute, and verify independently. Stop when further decomposition no
longer reduces the overall complexity of the work.

## Invariants

1. Every task states its problem and intended outcome.
2. Every task declares its dependencies, including when there are none.
3. Every task has at least one acceptance criterion.
4. Every task identifies the result it must produce.

## Behaviour

1. **Comprehensibility.** Explain the problem and solution in at most two
   short sentences each. A non-specialist can tell why the task matters
   and how the solution helps.
2. **Cognitive complexity.** Limit the knowledge, instructions, and
   context a participant needs to complete the task.
3. **Independent execution.** Once the declared dependencies are available,
   a participant can complete the task without continuous coordination.
4. **Independent verification.** A reviewer can assess the result without
   waiting for later tasks to finish.
5. **Failure isolation.** A participant can correct or repeat a failed
   task without invalidating unrelated work that others have completed.
6. **Proportionality.** Compare the complexity removed by a split with
   the coordination, additional dependencies, and duplicated work it
   introduces. Keep the work together when splitting costs more than it saves.
