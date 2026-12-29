---
title: 'Candidate 3: rejected alternatives'
description: What the author of candidate 3 considered and rejected, such as one shared package and a scheduler inside verify.
type: report
date: 2026-12-12
---

# Rationale: alternatives considered and rejected

Goal: one binary, clean boundaries, dependency inversion, with enforcement defined before more code moves.

## Package shape
- **One package per command plus a `shared` package.** Rejected. `shared` becomes the dumping ground that every package depends on, so cohesion goes to zero. I split it by reason to change: `kernel` (contracts only), `host` (Node effects), `git`, `assets`, `capacity`.
- **Keep init as one package holding verify, mutation and the installer** (today's layout). Rejected. Verify is needed by eval and by the dogfooded hooks, and its scheduler must be machine-wide. Making it a package inside `init` would force eval to depend on the installer.
- **Merge `host` into `kernel`.** Rejected. Kernel must stay types and pure code so it is a true leaf that fallow can prove has no effects. One mixed package would also let any domain import Node builtins through it.
- **Put `Git` impl inside `host`.** Rejected. Git is a `Proc` client; it needs no builtins. Keeping it out of `host` leaves `host` the only package that touches `node:*`, which is the checkable rule.
- **Separate `fs`, `proc`, `clock` packages (ISP at package level).** Rejected. Ports are already segregated at interface level; extra packages add graph edges and config with no new isolation.

## Where the scheduler lives
- **Inside `verify`.** Rejected. Eval spawns many `claude`/`copilot` processes and mutation is heavy; all three must draw from one pool or K concurrent runs overshoot the budget. One pool needs one owner.
- **A long-running daemon / unix socket broker.** Rejected for now. Agents launch `hancrafted verify` from hooks and subagents; a daemon adds lifecycle, crash and upgrade problems and cannot start itself reliably from a compiled binary. A per-user lease directory with heartbeats reuses the mkdir-lock and stale-reaping logic that already exists and survives crashes by reaping.
- **Keep per-repo lock at `<git-common-dir>`.** Rejected: it cannot see other repos, which is the stated requirement.
- **Serialize the whole run behind one lock** (today's test lock). Rejected: wastes cores. Leases carry a slot count, and only the short admission decision is serialized. Risk: starvation of wide requests; mitigated by FIFO tickets with aging, to be tested with the planned "K concurrent verifies" measurement.

## Ports and DI
- **A single fat `Context`/`Host` handed to every command.** Rejected: ISP violation and hides what a command really needs. Each command declares a narrow `XDeps`; `compose` picks from `Host`.
- **A DI container or service locator.** Rejected: one 30-line `compose` function is readable, type-checked and greppable.
- **Ports for npm, gh, archgate, promptfoo, claude.** Rejected, except eval's `Agent`, which already has three impls and a fake. The others are argv arrays; a wrapper would restate them.
- **Async `Fs`.** Rejected: markdown is synchronous end to end and survives as-is; local disk gains nothing from async.
- **A `LeaseStore` port in capacity.** Rejected: one impl, testable through testkit's memory `Fs`.
- **Domain ports owned by kernel.** Rejected. Rule: an interface lives with its client unless 3+ packages consume it (then kernel). So `Agent`, `Prompter` and `Capacity` stay in their owners.

## Enforcement
- **Only fallow zones.** Rejected: it cannot express "no `node:fs` outside host" or "`core/` has only pure files". Each rule gets the cheapest mechanism that can fail it; overlap is intentional only for the edge list (fallow + tsconfig references + package.json), and an archgate rule fails any drift between them.
- **Hand-maintained zones and references.** Rejected: three copies of one graph rot. `graph.json` is the source and `sync-graph.ts` generates fallow and tsconfig; a generated-file drift check keeps it honest.
- **Enforce `core/` and `shell/` folder names.** Rejected: markdown's Core/Module tree would have to move for no gain. The suffix classifier is the invariant; folders are convention.
- **Ban `Date.now` with oxlint.** Rejected: oxlint has no `no-restricted-syntax`; archgate regex does it.

## ADRs
- **Keep per-package `.archgate`.** Rejected by the operator and by the overlap (8 topics duplicated 2-3 times).
- **Merge everything into 5 mega-ADRs.** Rejected: an ADR with ten unrelated rules cannot be scoped or retired. 25 ADRs, each one decision, scoped by glob.
- **Reuse old ids.** Rejected: ARCH-005 meant "types suffix" in markdown. Fresh ids avoid silent meaning shifts; init's retire action handles targets.
- **Ship packs from a second copy in `init/assets`.** Rejected: the root `.archgate/adrs` is the single source; `gen:assets` snapshots tagged ADRs into the pack manifest, so dogfood and shipped rules cannot diverge.
- **Keep SKL-001..003.** Rejected: they govern skill content, which does not live here.

## Binary
- **Bun-only dev.** Rejected by the operator (Node for dev/tests). Consequence: two entrypoints differing only in which `Assets` adapter they build, because Node cannot load `with { type: "file" }`.
- **Promptfoo provider inside the binary.** Not possible: promptfoo loads it in its own process. Chosen: hidden `eval __provider` subcommand through promptfoo's `exec:` provider. Open risk: I did not verify that promptfoo's exec provider passes trace context; needs a spike in U5.

## Open items for the judge
- `Fs.mkdirExclusive` on APFS is atomic; not verified under heavy concurrency.
- The 25-ADR count and migration percentages are estimates.
