---
title: 'Candidate 2: rejected alternatives'
description: What the author of candidate 2 considered and rejected, such as a port for every effect.
type: report
date: 2026-12-12
---

# Rationale (candidate 2)

Chosen shape: functional core / imperative shell per domain, three shared ports in a types-only `kernel`,
one composition root. Alternatives I weighed and why they lost.

1. **Full hexagonal: every effect behind a port (FileSystem, Git, Clock, Env, Process).**
   Rejected. Init's `plan -> Action[] -> apply` and verify's `facts -> Plan` already keep logic away from
   effects without a filesystem interface [read]. A shared `FileSystem` would be ~20 methods used in four
   disjoint slices, and markdown's parity-proven sync gate would have to be rewritten for no behaviour gain.
   I kept ports only where there are two real implementations or a real bug to fix: `Processes`
   (`process.execPath` breaks in the binary), `CpuGovernor` (machine-wide state), `Assets` (bunfs vs disk).

2. **Consumer-owned ports everywhere, no kernel.**
   Purest dependency inversion, but verify, init, adr and eval would each redeclare the same spawn shape and
   each need its own test double. Rule adopted instead: one consumer, the consumer owns it; two, kernel does.

3. **Governor inside `verify`.**
   Rejected because `eval` (agent runs) and `verify mutation` also burn cores and must draw from the same pool.
   With the pool inside verify, eval would import verify or bypass the budget.

4. **Governor as a daemon (socket, one scheduler process).**
   Better fairness and live rebalancing, but it needs install, lifecycle, crash recovery and a protocol, on a
   fresh Mac, for a tool that runs in git hooks. One directory per slot taken by `mkdir` reuses the lock code
   that already exists, survives crashes through pid and heartbeat checks, and has no shared file to
   serialize. If U2's measurement shows poor fairness or thrash, the `CpuGovernor` port lets a daemon replace
   it without touching verify or eval.

5. **One shared ledger file under a lock for the pool.** Rejected: slots are independent facts, so separate them.

6. **Keep buffered `Termination { stdout, stderr, code }` as the command contract.**
   Works for markdown only. Verify must stream for minutes, init prompts, eval is long-running. Changing the
   contract now costs 40 disposable lines; changing it after five commands exist costs five adapters.

7. **Fewer packages: fold `host`, `assets`, `governor` into `cli`.**
   Then the composition root holds real logic and domain slow tests cannot use the real process adapter
   without importing `cli`. Three small adapter packages keep `cli` at registry + dispatch + two mains.

8. **More packages: split `mutation` out, one package per init integration, a `git` package.**
   Mutation is a gate with verify's config and lock needs; it stays a sub-area with today's one-way zone rule.
   Integrations are template builders for third-party tools and share one executor. Git has no shared questions.

9. **TypeScript project references as the boundary check.**
   With npm workspaces every package resolves through `node_modules` regardless of references, so they would
   not turn a forbidden import red [inferred]. They also force `composite` and declaration emit onto a repo
   that runs TS by type stripping. One root program plus fallow zones is simpler and actually enforces.

10. **A flat ADR renumbering (ARCH-001…).**
    Rejected: the H-pack ids are what `init` ships to targets. Keeping them means the monorepo is governed by
    the exact files it embeds, and overlaps resolve by "the pack wins". New prefixes (CLI, MD, EVAL) mark what
    is not shipped.

11. **`init` reaching packs through a callback port instead of importing `adr`.** A port for one pure function
    is ceremony. One explicit, entry-only domain edge is cheaper to read and is still zone-checked.

Open risks, stated plainly:
- The slot pool is unmeasured. U2's gate (K concurrent verifies, sampled load vs baseline) decides it.
- The promptfoo provider shim is unproven inside a compiled binary. Spike before U5.
- Two enforcement mappings are `[inferred]` (oxlint restricted-import patterns in overrides, fallow workspace
  zone resolution). Each needs its planted red in U1; archgate rules are the fallback.
- `ExitCode = 0 | 1 | 2` assumes markdown uses no other code. Check at U1.
