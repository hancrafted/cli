---
name: principle-make-work-recoverable
description: >-
  Use when planning work that can stop after a change takes effect,
  handing off unfinished work, resuming after context loss or deciding
  whether to retry, reverse or abandon a partially completed operation.
user-invocable: false
---

# PRIN09_make-work-recoverable

## Problem

Work can stop unexpectedly, and the original participant or
execution context may become unavailable. Starting over can duplicate
changes, invalidate completed work or lose important decisions.

## Solution

Design work so another participant can determine its current
state and safely resume, repeat or abandon it. Make recovery independent
of the original participant's memory.

## Invariants

1. Every task identifies its intended outcome and observable completion conditions.
2. Every declared irreversible operation identifies how to establish
   whether it took effect.
3. Every recovery point identifies completed work, outstanding work and
   unresolved uncertainty.
4. Every recovery instruction identifies the state in which it applies.

## Behaviour

1. **Interruption awareness.** Identify where interruption could leave
   work incomplete, inconsistent or in an uncertain state.
2. **Idempotency.** Prefer operations that produce the same intended
   state when repeated without duplicating their effects.
3. **Resumability.** Preserve sufficient progress, evidence and context
   for another participant to continue independently.
4. **Reconciliation.** Inspect the actual state before resuming. Determine
   what remains necessary rather than blindly repeating previous instructions.
5. **Reversibility.** Prefer reversible changes. Where reversal is
   impossible, establish how to confirm completion before attempting
   the operation.
6. **Safe recovery.** When the effects of an earlier action remain
   uncertain, avoid repeating potentially irreversible work until the
   uncertainty is resolved.
