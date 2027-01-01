---
type: adr
id: ARCH-005
title: 'The Machine-Wide Slot Pool'
domain: architecture
rules: true
files: ['packages/**/*.ts']
paths: ['packages/slots/**', 'packages/cli/src/lib/compose.impure.ts', 'packages/cli/src/lib/*pool*.ts', 'packages/cli/src/lib/*lease*.ts']
description: 'The CPU pool shared by every process on a machine is optional: it sits behind one kernel interface, one flag and one import in cli, so removing it is a deletion and a pool-off run asks for the same step sizes as before.'
---

# The Machine-Wide Slot Pool

## Context

Several agents run `verify` at once on one machine, each with its own test workers. Without a shared limit they take every core together and each run slows the others, so timeouts that hold on an idle machine fail under load. A pool that grants CPU slots across processes aims to fix that. With 16 concurrent gates in each of two repositories, 128 of 128 passed with the pool and 17 of 64 without. With 10 or fewer, 106 of 107 passed without it, and the pool made a run of 10 about 12 to 23 % longer. The pool is on by default, because several agents at once are the normal case, and cheap to delete.

Options:

1. **A pool every command imports.** Simple to call, but every domain then depends on one package and deleting it means editing all of them.
2. **A daemon that owns the slots.** One writer, but a process to start, supervise and upgrade on a machine with no installer.
3. **A pool behind a kernel interface, over plain files.** Commands see only `SlotPool`; the files need no daemon. Chosen.

## Decision

### 1. One seam (📜 Rule: `slot-seam`)

1. `SlotPool` types MUST live in `kernel`; `slots` MUST depend on it only, exporting only `slotPool(ports, limits)`, `createSlotCommand(ports, settings)` for the `slot` command, and `slotSettings(sources)` for the settings of the pool, made from what `cli` read. It MAY export the schema and the defaults of its config section too. The rules of the pool, its profiles and its settings MUST be in `slots`; `cli` only connects them.
2. Only `cli`'s `compose.impure.ts` and tests MAY import `@hancrafted/slots`.

### 2. Off switch

1. The pool MUST be off on `win32`, else `HANCRAFTED_SLOTS=on|off`, `CI` (off), then `slots.enabled` of the project config decide, default on.
2. Off, `cli` MUST wire `unboundedPool`, no step sizes; a vitest MUST compare both.
3. The slot profile MUST come from the user's `hancrafted.config.yaml`. A project config that names one MUST be refused. A bad profile MUST NOT fail a run. A broken user config MUST be named and ignored, because it must not fail the run of a project; `slot init` MUST refuse to write into it.

### 3. Nesting

1. `cli` MUST give cpu lease children `HANCRAFTED_LEASE=<id>:<cpu>`, which MUST skip the pool for `min(maximum, parent cpu)`; only `cli` MUST read it.

### 4. Semantics

1. A request MUST start if `min(maximum, free, floor(cores * idle))` reaches `minimum` (lone and `push` skip load) and get `min(maximum, free)`. `commit`, `other` MUST leave `min(pushReserve, floor(capacity / 6))` to `push`. A minimum above what the pool can ever give (the capacity, without this reserve for all but `push`) MUST become that number, at least 1, and the run MUST name both numbers. A parent's lease (§3.1) lowers it without a message. Load MUST be read per acquire.
2. Service MUST be `push`, `commit`, `other`, FIFO per class; the mutex holder MUST grant the whole queue; a cpu ticket MUST wait while one ahead does; each grant MUST count against idle cores left.
3. Records MUST be files under `<state directory>/slots`, reclaimed at a dead pid or 60 s old heartbeat. Mutex entry MUST rename a claim to the next generation, held while none is above; the highest MUST free at release, owner death or 10 s a waiter waited, never removed.
4. Heartbeats and a re-queued release MUST run under the mutex and swallow errors; `release()` MUST be idempotent. A heartbeat MUST NOT recreate a removed lease; its holder MUST run on and re-queue at most its holding and arrival.
5. `acquire` MUST throw on an undecodable ticket. Holders MUST sweep older generations, staging over 10 s, `.tmp` over 60 s.

### 5. Removal

1. Removal MUST delete only `packages/slots`, its zone, workspace and ARCH-003 entries, this ADR, `cli`'s `slotPool`, `slotSettings` and `slot` command lines, the `slot` command name, `loweredMinimum` in `kernel`, its note in `verify`, `init`'s `askChoice` and tests; equivalence MUST hold until then.

## Do's and Don'ts

### Do's

1. **DO** import `@hancrafted/slots` in `packages/cli/src/lib/compose.impure.ts` only. (Decision 1, 📜 Rule: `slot-seam`)
2. **DO** take a `SlotPool` as a port argument in a domain. (Decision 1)
3. **DO** run `HANCRAFTED_SLOTS=on` and `HANCRAFTED_SLOTS=off` to compare a run with and without the pool. (Decision 2)
4. **DO** merge `Lease.environment` into the environment of every process a lease covers. (Decision 3)
5. **DO** put a test for each timing in a record's lifetime: reclaim at a dead pid, at 60 s, a mutex generation freed at a dead owner and after 10 s of waiting, whatever the wall clock says, and a reclaimed live lease that re-queues, is re-granted and releases. (Decision 4)
6. **DO** prove a mutex change with real processes racing over one directory, with delays between every file operation. (Decision 4)
7. **DO** test a cross-process rule with several pools over one real directory, each with its own capacity, idle reading or clock. (Decision 4)

### Don'ts

1. **DON'T** import `@hancrafted/slots` from `verify`, `evals` or `kernel`. (Decision 1)
2. **DON'T** read `HANCRAFTED_LEASE`, `HANCRAFTED_SLOTS` or `HANCRAFTED_SLOT_PROFILE` outside `cli`. (Decision 2, 3)
3. **DON'T** add a daemon or a second state location for the pool. (Decision 4)
4. **DON'T** grant a lease smaller than its request's minimum, except where §3.1 or §4.1 lowers it. (Decision 3, 4)
5. **DON'T** let a domain branch on whether the pool is on. (Decision 2)

## Consequences

**Positive:**

1. **Removable:** deleting the pool is one package, one line and its tests.
2. **One-switch comparison:** `HANCRAFTED_SLOTS` turns the pool and its step sizes on and off for a measurement; off, `unboundedPool` grants every request at once.
3. **No daemon:** worktrees and repositories share the pool by path alone.

**Negative:**

1. **Two idle meters:** `cli` and `slots` each carry the load maths and its reading cache, so `slots` stays deletable.
2. **No backfill:** a cpu ticket behind a waiting one waits even when an idle core would run it, because under load that core is what the head waits for.
3. **Nested over-subscription:** a nested process takes its share of the parent's lease at once, through `Lease.environment`, so siblings under one parent may together exceed the parent's grant, bounded by the parent's own step concurrency.
4. **Push reserve:** while no push runs, up to `pushReserve` slots (2 by default) stay idle.
5. **Over-subscription on a busy machine:** a started request gets its full size even when fewer cores are idle. The free slots bound the excess.

**Risks:**

1. **A stalled process can still meet a successor inside the mutex.** Nobody removes or renames the highest generation, so a judgement can only claim the next number, and one rename wins it; a crashed holder or claimer leaves nothing two waiters can both take. What remains needs a stall past 10 s: a waiter frees a live holder only after it has itself slept 10 s while that generation stayed highest, so a holder stalled that long overlaps its successor. A step of the wall clock frees nobody, since the judgement never compares the holder's written time with the waiter's clock. A step forward past 10 s can still sweep a live claimer's staging folder, because the sweep judges litter by modification time; that claimer loses its claim and tries again. **Mitigation:** an admission takes milliseconds, and the worst case is two requests granted the same slots, which later admissions count as two leases. A waiter that claimed a number reused after a sweep sees the higher generation and gives it up. A race test runs 12 processes over a crashed holder with up to 40 ms before each rename; none overlapped.
2. **A saturated machine keeps a waiter waiting.** **Mitigation:** one decision covers the whole queue and never grants past a waiting cpu ticket, whatever capacity or idle reading each process has, so once a ticket heads the queue the cpu leases only end, and a request alone in an empty pool starts. The head waits no longer than the leases held when it reached the head. A push waits only for leases of earlier pushes, also after a re-queue, because a re-queued push asks for its first minimum.
3. **A pid is reused by an unrelated process.** **Mitigation:** the 60 s heartbeat limit reclaims a record that nobody refreshes.
4. **A run of push tickets keeps a lower class waiting.** Classes are strict, so `other` waits while pushes keep arriving. **Mitigation:** a push is a human act and ends, so a lower class waits only as long as the pushes ahead of it; no lease is ever pre-empted.
5. **Processes disagree on capacity or reserve.** Each process decides with its own profile and `HANCRAFTED_CPU_SLOTS`, so a mismatch moves the ceiling to whoever decides. **Mitigation:** the head is never passed either way; one environment sets one value for a measurement.
6. **A lost lease runs uncounted.** A holder whose lease was reclaimed runs until its re-queued ticket is granted, and a re-grant may count fewer slots than it runs, never below its minimum. A machine sleep past 60 s makes every lease look lost at once: the first admission after waking reclaims them all and fills the pool again, so up to about twice the capacity runs until the old work ends. **Mitigation:** the re-queued ticket keeps its first arrival time, so no cpu ticket behind it is granted while it waits. After a sleep nothing fails; work runs slower until the old leases end. A grace rule after a clock jump was rejected: a waking process has no earlier reading, and a shared marker would delay the reclaim of a stalled holder.
7. **The pool is unproven on Windows.** The mutex generations and every record write rely on atomic renames, and a Windows rename can fail while another process holds a file inside open. No test has run the pool there. **Mitigation:** `slotsEnabled` returns off on `win32`, so Windows runs the unbounded pool; a Windows CI job that runs the pool tests comes before the pool may be switched on there.

## Compliance and Enforcement

**Not built yet:** `slots.enabled`, the refusal of a project config that names a profile, and the user's `hancrafted.config.yaml`. The Story `one-config` builds them. Until then, the key is `slots` in `harness.config.json`, default off, and the user file is `config.json`.

1. **Rule** `slot-seam` (archgate, error): every `@hancrafted/slots` import outside `packages/slots`, and every value export of its `index.ts` but the three of §1.1.
2. **fallow** zones and ARCH-003: `slots` is allowed in no zone but `cli`'s, and `slots` itself reaches only `kernel`.
3. **knip:** an import of `@hancrafted/slots` without a manifest entry fails.
4. **vitest:** the pool-off and pool-on equivalence test, the slow-lane capacity test that samples the sum of lease cpu across processes at a fixed idle reading, the real-directory tests of a passed head, a reclaimed live lease and crash leftovers, and the multi-process mutex race test.
5. **Review:** a change to the grant rule, the mutex or the reclaim timings.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-002 Ports in Kernel, Adapters in Host](./ARCH-002-ports-in-kernel-adapters-in-host.md)
- [ARCH-003 Workspace Package Graph](./ARCH-003-workspace-package-graph.md)
- [HTEST-003 Test Lanes](./HTEST-003-test-lanes.md)
- [Slot pool load tests](../../packages/slots/docs/reports/slot-pool-load-tests.md)
- [Architecture sketch §2](../../docs/reports/architecture-sketch.md)
