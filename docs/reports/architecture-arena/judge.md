---
title: Verdict of the architecture arena
description: The scores of the three candidate designs, why candidate 1 became the base, and what was taken from the other two.
type: report
date: 2026-12-12
---

# Judge verdict: hancrafted base architecture

Goal: pick the base architecture for the `hancrafted` monorepo (one binary absorbing three repos, clean dependency inversion, one root `.archgate`).

**Recommendation: candidate 1 as the base**, with six grafts listed below. Candidate 2 is the runner-up. Candidate 3 is not a viable base without redesign in three places.

Labels: [verified] = I read the code or the installed tool's schema. [inferred] = reasoning from tool behaviour I did not run.

## Scores (1-5)

| criterion | C1 | C2 | C3 |
|---|---|---|---|
| 1 Dependency direction | 4 | 3 | 4 |
| 2 Minimality and cohesion | 4 | 4 | 2 |
| 3 Enforceability | 4 | 3 | 3 |
| 4 Migration fit | 3 | 5 | 3 |
| 5 Binary and runtime fit | 4 | 4 | 2 |
| 6 Dogfood coherence | 5 | 3 | 2 |
| **total** | **24** | **22** | **16** |

## Evidence per score

### Candidate 1 (9 packages, kernel types-only, `host` sole adapter, `slots`)
1. **4.** Kernel is types only, `host` is the only builtin importer, `cli` is the only composer. Two domain edges (`init -> adr`, `init -> verify`), both justified. Minus: every command receives the whole `Ports` bag through `CommandContext`; segregation starts one level down at `Pick<Ports,...>`.
2. **4.** Fewest packages. No Git, Prompt, Logger or argv abstraction. Gaps: `Fs.write` has no file mode though `apply.ts:101,176` write with `mode` [verified]; no `mkdtemp`; no id source for `randomUUID` (eval `cli.ts`, `cli-agent.ts`) [verified]. `tool:${string}` exclusivity is speculative.
3. **4.** All 18 rules name a mechanism that exists: fallow `publicFiles` and zones, oxlint `no-restricted-imports|globals|properties` [verified in fallow 3.51 schema and oxlint 1.96 schema]. `gate: true` in `zoneGlobs` already exists in `init/src/integrations/fallow/zones.ts:64` [verified]. Lease and environment rules are type-level (`execStep` needs a `Lease`; `environment` required), the strongest form here. Unproven: `composite` plus `noEmit` under `tsgo -b`, and fallow resolving workspace specifiers. Both are flagged by the candidate.
4. **3.** Markdown's Module shape is kept by MD-002, but it is ported onto `Fs` in U1 (node-host deleted, about 6 impure files re-shelled) and `src/packages/<m>` is flattened to `src/<m>`, which touches every import path of the one package that is parity-proven.
5. **4.** `proc.self` is right under bun and node; `proc.which` fixes `mutation/command.ts:27` [verified]. JS shim keeps the provider's structured row. Only candidate that saw graders import harness source by relative path (`evals/skills/*/graders/code/*.ts` import `../../../../harness/*.pure.ts`) [verified] and gave it an answer (materialized kit). Only one with `port:4318` exclusivity (endpoint is a constant, `export-environment.pure.ts:2`) [verified]. Hooks run from source, so a broken build cannot lock out the fix. Scheduler: FIFO tickets with backfill, pid and heartbeat reclaim, nested calls draw on the parent lease. Weak spots: capacity is a static `cores - 1` that ignores load from outside hancrafted; stale recovery of the short mkdir mutex and of dead waiters' tickets is not stated; how two children share one parent grant is not stated.
6. **5.** H ids kept, root `.archgate/adrs` is the pack source, the `core-bundle` copy is deleted. `packageGlob` as a project value matches HADR-001 ("project values in harness.config.json") [verified]. Host as the single gate matches shipped HMOD-006 §3 [verified]. Caught that eval GEN-004 links an issue URL while HCODE-004 fails on URLs [verified: HCODE-004 decision 2]. Minor: adding HCODE-006 to the shipped pack grows what targets receive.

### Candidate 2 (10 packages, three shared ports, shells use `node:fs` directly)
1. **3.** Cores are pure and only one domain edge exists. But only spawn, CPU and assets are inverted; every domain shell imports `node:fs`, so "domain free of I/O" holds for `core/` only. `kernel/testing` puts doubles in the contract package.
2. **4.** Smallest abstraction surface, and the single-consumer port rule is the best ownership rule of the three. `assets` as its own package is thin. Missing: exclusive resources, grader kit.
3. **3.** Every named mechanism exists (`coverage.requireAllFiles` [verified]). But no rule enforces "every heavy step holds a lease", and no rule limits builtins to one gate. The invariant set is the weakest of the three.
4. **5.** Markdown is untouched (about 95%), exit codes 0/1/2 match `termination.pure.ts:47-51` [verified], and the order keeps parity green at every step.
5. **4.** `Tool` union with `'self'` and `{repoBin}` gives one fix site for `execPath`. JS shim. One directory per slot is crash-safe and has no ledger. Grant folds in outside load. Nested sub-lease stated. Honest about being unmeasured. Gaps: no 4318 exclusivity, no grader kit, grant below `min` is undefined, slots taken above the grant are held idle.
6. **3.** H ids kept and root is the source. But shipped HMOD-006 says only a declared gate Package imports a builtin [verified], and this design puts `node:fs` in every shell while listing HMOD-006 as "merge" with no rewrite. Either every shell becomes a gate (the rule is hollow) or the repo is red against its own pack. The HMOD-001 rewrite also bakes `core/` and `shell/` into the pack targets receive.

### Candidate 3 (12 packages, `git` and `testkit` packages, `graph.json`)
1. **4.** All effects behind ports, narrow `XDeps` factories, no fat context. More edges than the others (`init -> adr, verify, git, assets`; `verify, eval -> git, capacity`).
2. **2.** Twelve packages. The `Git` port is the 8-method union both other candidates argue against. `architecture/graph.json` plus `sync-graph.ts` duplicates the `zoneGlobs` generator init already ships [verified]. Missing: stdin, which `verify push` reads (`init/src/verify/command.ts:83-85`) [verified]; `process` is banned outside host and no port carries it. Missing: nested leases.
3. **3.** `allowTypeOnly`, `publicFiles` exist [verified]; "oxlint has no `no-restricted-syntax`" is correct for 1.96 [verified]. Several rules are proxies: `max-lines` on `compose.ts` for "only wires", regex for `new` of adapters. "Only cli may import a domain's `index.ts`, others only `contract.ts`" is not expressible with one zone per package; it needs a contract zone the sketch does not define.
4. **3.** Markdown changes only `node-host.impure.ts` and keeps its folders, which is good. Cost elsewhere: `Git` and `Env` reshaping, and every ADR id changes.
5. **2.** promptfoo `exec:` returns stdout as the output; `provider.ts` returns `{output, metadata, error}` and reads `context.traceparent` and `label` [verified], so graders and tracing lose data [inferred for exec's shape]. A leased step that runs `hancrafted ...` acquires again with no parent-lease rule, so a full pool deadlocks. Hooks call `dist/hancrafted` with no bootstrap or stale-binary rule. Good parts: binary smoke test outside the repo, lease owner metadata, `snapshot()`.
6. **2.** Fresh ids push every adopter through retire. HADR-001..003 and HMOD-002..005 are merged into one ADR each, against HADR-001's one-decision rule and size budget [verified: seven files of 72-83 lines]. Shipped `layout` ADRs carry `packages/*/src/**` globs, which is project prose in a pack. HMOD-006 and HDEP-003 fold into repo-private ARCH-001, so targets lose the boundaries and graph-base ADRs.

## Grafts onto candidate 1

From candidate 2:
1. **Narrow factories and a lazy registry.** `createXCommand(ports: XPorts)` with `Entry.load()` replaces handing the full `Ports` bag to every command. A `markdown check` in a hook then never loads OTel.
2. **Leave markdown on its own gate in U1.** Declare `markdown/foundation` a second gate zone (HMOD-006 allows declared gates) and keep `src/packages/**` paths. Move it onto `Fs` later, or never. This buys C2's migration score without changing C1's rule shape. Take C2's unit order with it: contract first, parity green throughout.
3. **Load-aware grant plus `requireAllFiles`.** Cap a lease at `floor(cores * idle)` so non-hancrafted load counts, define the below-`min` case as "wait", and turn on fallow `coverage.requireAllFiles` so no file sits outside a zone. Also adopt the rule "a port with one consumer lives in that consumer" (Prompter in init, Agent in eval).

From candidate 3:
1. **Binary smoke test outside the repo.** Compile, move the binary to an empty temp dir, run `init --yes` and `adr packs`. It is the only check that proves no asset read falls back to the source tree.
2. **Lease owner and pool snapshot.** `owner: {repo, worktree, session}` on each lease, `snapshot()` and `verify --status`, and an `AbortSignal` on `acquire`. Needed to debug a stuck pool and to add per-repo fairness later.
3. **`contract.ts` as a second public file.** `init -> verify` and `init -> adr` go through a types-and-constants file under fallow `allowTypeOnly` or its own zone, so the installer never pulls in a domain's command.

Fixes candidate 1 needs regardless: file mode on `Fs.write`, a temp-dir and id source, stale recovery for the pool mutex and for dead tickets, and a stated rule for children sharing a parent lease.

## Claims I believe are wrong

- **C2, rationale 9:** project references "would not turn a forbidden import red". Under `composite`, a source file outside the project's `include` that is not covered by a reference is an error (TS6307) [inferred, not run under tsgo]. Dropping references is still a fair choice; the stated reason is not.
- **C2, §1:** "no shared ledger, so there is nothing to serialize". The FIFO ticket queue is shared state, and "oldest live ticket" needs a liveness check on other owners.
- **C2, §5:** HMOD-006 "merge" with no rewrite. It contradicts the design's own shells [verified above].
- **C3, §2.6 and rationale:** promptfoo's `exec:` provider can stand in for `provider.ts`. It drops the metadata row [inferred].
- **C3, §1 and §2.2:** kernel is said to own "branded paths", yet every port takes plain `string`. And `Capacity` sits in the implementer's package while the stated rule is "an interface lives with its client".
- **C3, §5:** "a shipped pack ADR keeps its pack". HMOD-006 and HDEP-003 leave the shipped set, and CODE-006 keeps GEN-004 unchanged beside CODE-004, which fails on its issue URLs.
- **C3, §4:** `path` is banned outside host, but no path helper is listed in kernel, so domains cannot join paths.
- **C1, §3:** "`Fs` is narrow" understates it. Nine methods, and still short of what `apply.ts` and eval need (mode, temp dir, ids).
- **C1, §7:** "about 90% of markdown files survive as-is" does not count the `src/packages/<m>` to `src/<m>` move, which rewrites import paths across the package.

## Unverified by anyone

Fallow resolving `@hancrafted/*` workspace specifiers to zones, `composite` with `noEmit` under `tsgo -b`, the promptfoo shim inside a compiled binary, and the pool under K concurrent runs. Each needs its planted red or spike in U1/U2 before anything depends on it. One unused lever: fallow 3.51 has `boundaries.calls.forbidden` (`{from, callee}` per zone) [verified in schema], which could replace the archgate regexes for `Date.now` and `process.*`.
