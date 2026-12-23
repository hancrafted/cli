---
name: principle-verification-by-design
description: >-
  Use when designing evidence for a claim, choosing a verifier, assessing
  test coverage, or deciding whether to accept a result. Check that the
  verifier detects a plausible failure for the expected reason and accepts
  alternative ways to meet the promise. Distinguish evidence of the outcome
  from evidence that a step ran.
user-invocable: false
---

# PRIN06_verification-by-design

## Problem

A correct-looking result can come from a flawed process,
and a passing check can give false confidence. Participants may rely
on claims that the evidence does not support.

## Solution

Design verification alongside the work. Show what evidence
supports each claim and how the verifier distinguishes success from failure.

## Invariants

1. Every acceptance criterion identifies its claim, required evidence and verifier.
2. Every expected result references the requirement or source it came from.
3. Every verification result identifies the criterion assessed and the outcome.
4. Every verifier references a known failure, its expected rejection reason
   and evidence of the actual rejection.
5. The completion report marks each criterion as satisfied, failed or unverified.

## Behaviour

1. **Direct evidence.** Observe the promised outcome. Verify the process
   too when the agreement requires a particular method or source.
2. **Independent expectations.** Derive the expected result without using
   the result under review. Challenge assumptions shared by both methods.
3. **Sensitivity.** Confirm the check ran on the intended work. Establish
   that it rejects a plausible failure for the expected reason.
4. **Specificity.** Establish that the verifier accepts a different valid
   way to meet the same obligation. Reuse prior evidence for both rejection
   and acceptance while the verifier and its assumptions still apply.
5. **Reproducibility.** Include enough evidence for another participant
   to repeat the check or independently assess the result.
6. **Coverage.** Limit claims to what the evidence establishes. Identify
   indirect evidence, gaps and remaining uncertainty.
