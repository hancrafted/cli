---
type: adr
id: ARCH-005
title: 'The Machine-Wide Slot Pool'
domain: architecture
rules: true
files: ['packages/**/*.ts']
paths: ['packages/slots/**', 'packages/cli/src/compose.ts', 'packages/cli/src/*pool*.ts', 'packages/cli/src/*lease*.ts', 'packages/cli/src/slots-setting*.ts']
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

1. `SlotRequest`, `Lease`, `LeaseOwner`, `PoolSnapshot` and `SlotPool` MUST live in `kernel`; `verify` and `eval` MUST depend on that interface only.
2. Only `packages/cli/src/compose.ts` and the `*.test.ts` files of `cli` MAY import `@hancrafted/slots`.
3. `slots` MUST depend only on `kernel` and export one function, `slotPool(ports, capacity)`.

### 2. One off switch

1. The pool MUST be off on `win32`. Elsewhere `HANCRAFTED_SLOTS=on|off` MUST win, then `CI` set means off, then the `slots` key of `harness.config.json`; with none of them the pool MUST be off.
2. Off, `cli` MUST wire `unboundedPool`, which grants every request at once.
3. A vitest MUST run one plan under both pools and compare the step results.

### 3. Nesting lives in cli

1. A cpu lease MUST hand its children `HANCRAFTED_LEASE=<id>:<cpu>` through `Lease.environment`, set by one wrapper in `cli` around either pool.
2. A process that has the variable MUST NOT touch the machine pool and MUST get `min(maximum, parent cpu)` at once.
3. `slots` and the domains MUST NOT know the variable.

### 4. Pool semantics

1. A grant MUST be `min(maximum, free slots, floor(cores * idle))`; a grant below `minimum` MUST wait, never shrink. A request alone in an empty pool MUST get its minimum. Either pool MUST read the load at each acquire, reusing a reading under 1 s old.
2. Tickets MUST be served by class, `push` then `commit` then `other`, first in, first out within a class. A cpu ticket MUST wait while a cpu ticket ahead of it waits, each grant MUST count against the idle cores left for the tickets behind it, and a running lease MUST NOT be pre-empted.
3. State MUST be one file per lease and per ticket under `<state directory>/slots`, admitted under a mutex directory that carries its owner's token. A waiter breaks it when the owner pid is dead or it is older than 10 s: it renames the mutex aside, deletes it only if the token is the one it judged stale, and otherwise renames it back. A holder deletes it only if it still carries its own token.
4. A record whose pid is dead or whose heartbeat is older than 60 s MUST be reclaimed; a lease MUST heartbeat while held and `release()` MUST be idempotent.

### 5. Removal

1. Removal MUST need only these edits: delete `packages/slots`, its zones, workspace entry and ARCH-003 edge, and this ADR; remove the `slotPool` line and the tests that name it from `cli`.
2. The equivalence test MUST stay green until then.

## Do's and Don'ts

### Do's

1. **DO** import `@hancrafted/slots` in `packages/cli/src/compose.ts` only. (Decision 1, 📜 Rule: `slot-seam`)
2. **DO** take a `SlotPool` as a port argument in a domain. (Decision 1)
3. **DO** run `HANCRAFTED_SLOTS=on` and `HANCRAFTED_SLOTS=off` to compare a run with and without the pool. (Decision 2)
4. **DO** merge `Lease.environment` into the environment of every process a lease covers. (Decision 3)
5. **DO** put a test for each timing in a record's lifetime: reclaim at a dead pid, at 60 s, and a mutex break at 10 s. (Decision 4)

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

**Risks:**

1. **Two waiters break one stale mutex and both enter: narrowed, not closed.** The token check stops a waiter from deleting a mutex that another waiter broke and re-acquired. A mutex taken by mistake goes back under its name, and that rename refuses to replace a mutex that exists. The window that remains: while a mistaken breaker or releaser holds a live mutex aside, the name is free, so a third process can make a new mutex and enter beside the live holder; the breaker then deletes the orphan. It needs three processes, a stale judgement that went out of date, and a few microseconds. **Mitigation:** the worst case is two requests granted the same slots, which later admissions count as two leases. A crash mid-break leaves one `mutex.<purpose>.<token>` directory that nothing reads.
2. **A saturated machine keeps a waiter waiting.** **Mitigation:** no cpu ticket passes a waiting one, so once a ticket heads the queue the cpu leases only end, and a request alone in an empty pool gets its minimum. The head therefore waits no longer than the leases held when it reached the head.
3. **A pid is reused by an unrelated process.** **Mitigation:** the 60 s heartbeat limit reclaims a record that nobody refreshes.
4. **A run of push tickets keeps a lower class waiting.** Classes are strict, so `other` waits while pushes keep arriving. **Mitigation:** a push is a human act and ends, so a lower class waits only as long as the pushes ahead of it; no lease is ever pre-empted.
5. **The pool is unproven on Windows.** The mutex break and every record write rely on atomic renames, and a Windows rename can fail while another process holds a file inside open. No test has run the pool there. **Mitigation:** `slotsEnabled` returns off on `win32`, so Windows runs the unbounded pool; a Windows CI job that runs the pool tests comes before the pool may be switched on there.

## Compliance and Enforcement

1. **Rule** `slot-seam` (archgate, error): every `@hancrafted/slots` import outside `packages/slots`.
2. **fallow** zones and ARCH-003: `slots` is allowed in no zone but `cli`'s, and `slots` itself reaches only `kernel`.
3. **knip:** an import of `@hancrafted/slots` without a manifest entry fails.
4. **vitest:** the pool-off and pool-on equivalence test, and the slow-lane capacity test that samples the sum of lease cpu across processes at a fixed idle reading.
5. **Review:** a change to the grant rule, the mutex or the reclaim timings.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-002 Ports in Kernel, Adapters in Host](./ARCH-002-ports-in-kernel-adapters-in-host.md)
- [ARCH-003 Workspace Package Graph](./ARCH-003-workspace-package-graph.md)
- [HTEST-003 Test Lanes](./HTEST-003-test-lanes.md)
- [Architecture sketch §2](../../docs/architecture/sketch.md)
