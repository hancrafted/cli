---
type: adr
id: ARCH-005
title: 'The Machine-Wide Slot Pool'
domain: architecture
rules: true
files: ['packages/**/*.ts']
paths: ['packages/slots/**', 'packages/cli/src/lib/compose.impure.ts', 'packages/cli/src/lib/*pool*.ts', 'packages/cli/src/lib/*lease*.ts', 'packages/cli/src/lib/slots-setting*.ts']
description: 'The CPU and exclusive-resource pool shared by every process on a machine is optional: it sits behind one kernel interface, one flag and one import in cli, so removing it is a deletion and a pool-off run behaves the same.'
---

# The Machine-Wide Slot Pool

## Context

Several agents run `verify` at once on one machine, each with its own test workers. Without a shared limit they take every core together and each run slows the others, so timeouts that hold on an idle machine fail under load. A pool that grants CPU slots across processes aims to fix that. Measured with 4 and 8 concurrent runs, it prevented no failure once `verify` stopped lowering the project test timeout, and it lengthened the makespan by 14 to 25 %. The pool is therefore off by default, cheap to switch on and cheap to delete, until a run at 16 concurrent runs says otherwise.

Options:

1. **A pool every command imports.** Simple to call, but every domain then depends on one package and deleting it means editing all of them.
2. **A daemon that owns the slots.** One writer, but a process to start, supervise and upgrade on a machine with no installer.
3. **A pool behind a kernel interface, over plain files.** Commands see only `SlotPool`; the files need no daemon. Chosen.

## Decision

### 1. One seam (📜 Rule: `slot-seam`)

1. `SlotPool` and its types MUST live in `kernel`; `verify` and `eval` MUST depend on them only.
2. Only `cli/src/lib/compose.impure.ts` and `cli` tests MAY import `@hancrafted/slots`.
3. `slots` MUST depend only on `kernel` and export one function, `slotPool(ports, capacity)`.

### 2. One off switch

1. The pool MUST be off on `win32`; elsewhere `HANCRAFTED_SLOTS=on|off` wins, then `CI` set means off, then `slots` in `harness.config.json`, else off.
2. Off, `cli` MUST wire `unboundedPool`, which grants at once.
3. A vitest MUST compare one plan's step results under both pools.

### 3. Nesting lives in cli

1. A `cli` wrapper of either pool MUST pass a cpu lease's children `HANCRAFTED_LEASE=<id>:<cpu>` via `Lease.environment`.
2. A process with it MUST skip the machine pool and get `min(maximum, parent cpu)` at once.
3. `slots` and the domains MUST NOT read it.

### 4. Pool semantics

1. A grant MUST be `min(maximum, free slots, floor(cores * idle))`, never below `minimum`; a lone request in an empty pool and a `push` request MUST get at least their minimum while free slots allow. A `commit` or `other` grant MUST leave `min(2, floor(capacity / 6))` slots free for `push`. Both pools MUST read the load per acquire, reusing one under 1 s old.
2. Tickets MUST be served `push`, `commit`, `other`, FIFO within a class. The mutex holder MUST decide the whole queue and write a lease for every ticket it grants, whichever process owns it. A cpu ticket MUST wait while one ahead of it waits; each grant MUST count against the idle cores left behind it. No lease is pre-empted.
3. State MUST be a file per lease and ticket under `<state directory>/slots`, admitted under a token-carrying mutex directory broken at a dead owner or after 10 s. A breaker MUST hold a break lock (broken only by age), judge again under it and never rename a mutex back.
4. A record MUST be reclaimed at a dead pid or a heartbeat older than 60 s; a held lease MUST heartbeat under the mutex and `release()` MUST be idempotent. A heartbeat MUST NOT recreate a lease file another process removed: the holder MUST keep running, re-queue its own request capped at what it holds, with its first arrival time, heartbeat what it is granted, and release under the mutex.
5. `acquire` MUST throw for a request whose ticket the record codec cannot read back. Admission MUST remove a staging or taken directory older than 10 s and a `.tmp` record older than 60 s.

### 5. Removal

1. Removal MUST take only deleting `packages/slots`, its zones, workspace entry, ARCH-003 edge and this ADR, and the `slotPool` line and its tests in `cli`. The equivalence test MUST stay green until then.

## Do's and Don'ts

### Do's

1. **DO** import `@hancrafted/slots` in `packages/cli/src/lib/compose.impure.ts` only. (Decision 1, 📜 Rule: `slot-seam`)
2. **DO** take a `SlotPool` as a port argument in a domain. (Decision 1)
3. **DO** run `HANCRAFTED_SLOTS=on` and `HANCRAFTED_SLOTS=off` to compare a run with and without the pool. (Decision 2)
4. **DO** merge `Lease.environment` into the environment of every process a lease covers. (Decision 3)
5. **DO** put a test for each timing in a record's lifetime: reclaim at a dead pid, at 60 s, a mutex break at 10 s, a break lock that waits out a dead breaker until 10 s, and a reclaimed live lease that re-queues, is re-granted and releases. (Decision 4)
6. **DO** test a cross-process rule with several pools over one real directory, each with its own capacity, idle reading or clock. (Decision 4)

### Don'ts

1. **DON'T** import `@hancrafted/slots` from `verify`, `eval` or `kernel`. (Decision 1)
2. **DON'T** read `HANCRAFTED_LEASE` or `HANCRAFTED_SLOTS` outside `cli`. (Decision 3)
3. **DON'T** add a daemon or a second state location for the pool. (Decision 4)
4. **DON'T** grant a lease smaller than its request's minimum. (Decision 4)
5. **DON'T** let a domain branch on whether the pool is on. (Decision 2)

## Consequences

**Positive:**

1. **Removable:** deleting the pool is one package, one line and its tests.
2. **One-variable comparison:** `HANCRAFTED_SLOTS` turns the pool on and off for a measurement.
3. **No daemon:** worktrees and repositories share the pool by path alone.

**Negative:**

1. **Two idle meters:** `cli` and `slots` each carry the load maths and its reading cache, so `slots` stays deletable.
2. **No backfill:** a cpu ticket behind a waiting one waits even when an idle core would run it, because under load that core is what the head waits for.
3. **Nested over-subscription:** siblings under one parent may together exceed the parent's grant, bounded by the parent's own step concurrency.
4. **Push reserve:** while no push runs, up to 2 of 15 slots on 16 cores stay idle, measured by the K=16 run.

**Risks:**

1. **A stalled process can still meet a successor inside the mutex.** Breakers queue behind the break lock and judge again under it, and only a breaker or the holder removes a mutex, so a stale judgement no longer removes a live one. What remains needs a stall past 10 s: a holder stalled that long is broken and overlaps its successor, and a breaker stalled that long inside the break lock can be broken by age, so two breakers judge at once. **Mitigation:** an admission takes milliseconds, and the worst case is two requests granted the same slots, which later admissions count as two leases. A process killed inside the break lock delays breaking, never a normal entry, for up to 10 s; admission sweeps what a crash leaves. Two breakers that both judge a dead breaker's lock stale can still take one lock twice (open, U3i).
2. **A saturated machine keeps a waiter waiting.** **Mitigation:** one decision covers the whole queue and never grants past a waiting cpu ticket, whatever capacity or idle reading each process has, so once a ticket heads the queue the cpu leases only end, and a request alone in an empty pool gets its minimum. The head waits no longer than the leases held when it reached the head. A push waits only for leases of earlier pushes, also after a re-queue, because a re-queued push asks for its first minimum.
3. **A pid is reused by an unrelated process.** **Mitigation:** the 60 s heartbeat limit reclaims a record that nobody refreshes.
4. **A run of push tickets keeps a lower class waiting.** Classes are strict, so `other` waits while pushes keep arriving. **Mitigation:** a push is a human act and ends, so a lower class waits only as long as the pushes ahead of it; no lease is ever pre-empted.
5. **Processes disagree on capacity.** Each process decides with its own `HANCRAFTED_CPU_SLOTS`, so a mismatch moves the ceiling to whoever decides. **Mitigation:** the head is never passed either way; one environment sets one value for a measurement.
6. **A lost lease runs uncounted.** A holder whose lease was reclaimed runs until its re-queued ticket is granted, and a re-grant may count fewer slots than it runs, never below its minimum. A machine sleep past 60 s makes every lease look lost at once: the first admission after waking reclaims them all and fills the pool again, so up to about twice the capacity runs until the old work ends. **Mitigation:** the re-queued ticket keeps its first arrival time, so no cpu ticket behind it is granted while it waits. After a sleep nothing fails; work runs slower until the old leases end. A grace rule after a clock jump was rejected: a process started on waking has no earlier reading to compare, and a pool-wide marker would delay the reclaim of a lone stalled holder.
7. **The pool is unproven on Windows.** The mutex break and every record write rely on atomic renames, and a Windows rename can fail while another process holds a file inside open. No test has run the pool there. **Mitigation:** `slotsEnabled` returns off on `win32`, so Windows runs the unbounded pool; a Windows CI job that runs the pool tests comes before the pool may be switched on there.

## Compliance and Enforcement

1. **Rule** `slot-seam` (archgate, error): every `@hancrafted/slots` import outside `packages/slots`.
2. **fallow** zones and ARCH-003: `slots` is allowed in no zone but `cli`'s, and `slots` itself reaches only `kernel`.
3. **knip:** an import of `@hancrafted/slots` without a manifest entry fails.
4. **vitest:** the pool-off and pool-on equivalence test, and the slow-lane capacity test that samples the sum of lease cpu across processes at a fixed idle reading, and the real-directory tests of a passed head, a reclaimed live lease and crash leftovers.
5. **Review:** a change to the grant rule, the mutex or the reclaim timings.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-002 Ports in Kernel, Adapters in Host](./ARCH-002-ports-in-kernel-adapters-in-host.md)
- [ARCH-003 Workspace Package Graph](./ARCH-003-workspace-package-graph.md)
- [HTEST-003 Test Lanes](./HTEST-003-test-lanes.md)
- [Architecture sketch §2](../../docs/architecture/sketch.md)
