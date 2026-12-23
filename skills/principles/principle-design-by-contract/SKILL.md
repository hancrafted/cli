---
name: principle-design-by-contract
description: >-
  Use when agreeing on what a research brief must establish, setting
  editorial review criteria, designing an interface, API or schema,
  or deciding how to verify a handoff. Apply when
  replacing a participant, diagnosing incompatible results, reconciling
  conflicting definitions or assessing how a contract change affects
  existing consumers.
user-invocable: false
---

# PRIN05_design-by-contract

## Problem

Two participants can each finish their work and still produce
incompatible results. They may have assumed different things about what
one would deliver and the other would accept.

## Solution

Agree on what each side will deliver and how the other
can assess it. Express contractual obligations in a mechanically
verifiable form wherever possible, preserving judgment where necessary.

## Invariants

1. Every handoff names who provides the result and who assesses it.
2. Each promised result has acceptance criteria and a verification method.
3. Every obligation marked as requiring judgment identifies the
   decision-maker, assessment criteria and required evidence.
4. Each obligation has one authoritative definition.
5. Each obligation marked as mechanically verifiable states its
   preconditions, postconditions, invariants and failure conditions.
6. Every obligation marked as mechanically verifiable references an
   executable check.

## Behaviour

1. **Agreement first.** Before either side relies on the handoff, agree
   on what each needs and guarantees. Reuse an existing brief or request
   when it makes those promises clear.
2. **Verification.** Use executable checks for obligations that fixed
   rules can settle. Where judgment matters, agree on who weighs the evidence
   and how. A citation check cannot tell whether a source supports a claim.
3. **Failure.** Agree on how to report failure, which guarantees still
   hold and what others can safely do next.
4. **Substitutability.** Specify only what others rely on. Could another
   participant use a different method without forcing others to adapt?
5. **Maintainability.** Keep one authoritative definition per promise.
   Consider a likely change and check whether it would force participants
   to update unrelated work or synchronise copies by hand.
6. **Compatibility.** Before changing a guarantee, identify who relies
   on it. Preserve it until they adopt the change or explicitly accept
   the incompatibility.
