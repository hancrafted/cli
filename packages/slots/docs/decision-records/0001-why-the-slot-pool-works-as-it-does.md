---
title: Why the slot pool works as it does
description: Why a request gets its full size on a busy machine, why the profile is in the config folder, and why the lock is a folder of numbered generations.
type: technical-decision
status: accepted
verified:
  - { by: human:hancrafted, at: 2026-12-29T10:49:48Z }
---

# Why the slot pool works as it does

## Context

[ARCH-005](../../../../.archgate/adrs/ARCH-005-machine-wide-slot-pool.md) holds the rules of the pool and most of their reasons. It is close to the size limit of an ADR, so the reasons that did not fit are here. A change to a rule of the pool must look at both.

## Decision

1. **A request that starts gets its full size and not only the idle cores.** The idle reading covers the last seconds and includes the steps of the same run that just ended. A lease never grows, so a size cut by that reading would stay small.
2. **The profile of a user is in the config folder and not in the state folder.** The state folder is a cache, and a cleaner may empty it.
3. **The lock stays one folder of numbered generations.** The version before it broke an old lock with the help of a second lock. When a process crashed while it held the second lock, two waiters could both judge it old and both enter. Risk 1 of ARCH-005 has the measurement.

A request that finds an empty pool starts whatever the load is. The reason is in [What a verify run proves](../../../verify/docs/decision-records/0001-what-a-verify-run-proves.md).

No rule can enforce this. The tests of the pool check the behaviour, [`mutex-processes.test.ts`](../../src/mutex/mutex-processes.test.ts) for the lock.

## Consequences

The reasons stay with the pool when its rules change. The price is one more document beside ARCH-005.
