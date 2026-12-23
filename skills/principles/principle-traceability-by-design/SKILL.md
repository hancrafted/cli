---
name: principle-traceability-by-design
description: >-
  Use when deciding what evidence must survive a handoff, preparing a result
  for independent review, or tracing a disputed outcome to its source.
  Apply when an input, assumption or decision changes and you need to
  identify which downstream results require reassessment.
user-invocable: false
---

# PRIN08_traceability-by-design

## Problem

When work passes between participants, the origins of a result
and the decisions that shaped it can become unclear. A mistake can propagate
without anyone knowing which other results it affects.

## Solution

Design work so an independent participant can trace a result
back to its sources, decisions and verification evidence. Make it possible
to identify which subsequent results depend on it.

## Invariants

1. Every result identifies its originating task and producer.
2. Every declared input references its source.
3. Every recorded decision identifies the decision-maker, rationale and
   supporting evidence.
4. Every accepted result references its verification evidence and
   acceptance decision.
5. Every handoff links the producing task to the consuming task.

## Behaviour

1. **Provenance.** Identify the sources, instructions and conditions that
   materially influenced the result.
2. **Decision rationale.** Preserve consequential decisions and their
   justification, particularly where reasonable alternatives existed.
3. **Continuity.** Maintain traceability across participants, tools and
   execution contexts. A handoff must not sever the chain of evidence.
4. **Impact analysis.** When an input, assumption or decision changes,
   identify which dependent results require reassessment.
5. **Durability.** Preserve evidence independently of temporary execution
   contexts, private conversations and individual memory.
6. **Proportionality.** Reuse existing records. Capture missing information
   where it improves accountability, verification or recovery.
