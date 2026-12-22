---
name: principle-shift-left
description: >-
  Use when defining acceptance tests, investigating feasibility, or deciding
  whether to proceed with an unverified assumption. Check external
  dependencies and required decisions before work relies on them. When a
  missing fact could invalidate the approach, choose a small spike,
  research task, or prototype that could change the decision. Distinguish
  uncertainty you can resolve independently from residual risk that
  requires someone else's authority.
user-invocable: false
---

# PRIN01_shift-left

## Problem

The later we discover a false assumption, missing dependency,
unresolved decision, or defect, the more work we risk invalidating. Agents
can compound the cost by building on each other's unverified results.

## Solution

Actively seek out and reduce uncertainty as early as possible.
Define how to test each acceptance criterion as part of the specification.

## Invariants

1. Every acceptance criterion links to at least one test.
2. Every declared critical assumption links to evidence or an explicit
   acceptance of the remaining risk.
3. Each risk acceptance names the decision-maker.

## Behaviour

1. Identify what could invalidate your approach. Ask: if this assumption
   is wrong, what work becomes invalid, and how difficult would recovery be?
   Treat an assumption as critical if being wrong would threaten the intended
   outcome, cause substantial rework, or have consequences that are difficult
   to reverse.
2. Investigate independently. Run a spike, research an open question, or
   build a prototype. Prefer the smallest investigation that could change
   your decision.
3. Before relying on a critical assumption, assess whether the evidence
   supports it. If it falls short, proceed with dependent work only when
   someone with authority has explicitly accepted the remaining risk.
4. Identify external dependencies early and confirm their availability.
5. Check that each test addresses its acceptance criterion. Run it as soon
   as the necessary evidence exists.
6. Proceed within your authority. Escalate when resolving an uncertainty
   requires a decision outside your authority. Bring the evidence, available
   options, and your recommendation. Continue independent work while awaiting
   a decision.

## Example

We develop the CLI on macOS and have no Windows machine
available. Before building a command that lists file names, an agent
writes and runs tests on macOS that expect `guide.md` from both
`docs\guide.md` and `docs/guide.md`. The first test catches a parser
that splits only on `/`. The agent fixes the parser and reruns both tests
on macOS. The project owner accepts the risk of proceeding without a
Windows run. The agent records that decision, the test results, and what
remains unverified: whether the command works on Windows.
