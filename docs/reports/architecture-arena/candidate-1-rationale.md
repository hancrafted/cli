---
title: 'Candidate 1: rejected alternatives'
description: What the author of candidate 1 considered and rejected, such as a single package, a Git port and a scheduler daemon.
type: report
date: 2026-12-12
---

# Rationale: alternatives considered and rejected

**One npm package with `src/packages/<p>/` instead of workspaces.** This was the runner-up. HMOD would apply verbatim, there would be one package.json and no project references, and fallow zones would carry every boundary. I rejected it for three reasons. Runtime deps can't be scoped per domain: promptfoo/OTel belong to eval and marked/yaml to markdown, and "only eval may import @opentelemetry" would become a hand-written rule. The imported history already sits at `packages/<name>/`, where `git log --follow` works today. And tsgo -b project references give incremental per-package typechecks. The cost of workspaces is two boundary levels: workspace packages and the HMOD modules inside them. HMOD-001's `packageGlob` rewrite pays that cost once, and targets that are monorepos benefit too.

**Ports owned by each consumer (per-domain interfaces, structurally satisfied by host).** This is the purest DIP. I rejected it because five small ports, each used by three or more domains, would become 5×N near-identical interfaces kept in sync only by structural typing. `Pick<Ports, ...>` gives each shell the same segregation from one definition.

**No kernel. Domains define a structural `Termination`, and cli checks the fit.** I rejected it because the command contract must stream (`verify` and `eval` run for minutes) and read stdin (`verify push`). A buffered `{stdout, stderr, code}` copied three times can't express that. markdown keeps its pure `Termination` internally, and its entry adapts it.

**A Git port.** Rejected. verify needs merge-base, diff names and push refs. init needs `git init` and inside-worktree detection. eval needs rev-parse and archive. The union of those is a fat interface, and splitting it per domain is what per-domain `*-git.impure.ts` files over `proc` already are.

**Keep idle-sampling worker counts plus the per-repo `test.lock`.** Rejected. N agents sample the same idle CPU at the same instant and each takes `cores × idle`, which is the race the operator is seeing. The lock lives in `<git-common-dir>`, so it never sees another repo. A lease pool under a machine-global path is the single source of truth among hancrafted processes. Idle sampling survives only to stretch `testTimeout` under load that hancrafted doesn't own.

**A scheduler daemon (unix socket, one long-lived process).** Rejected. It needs install and launchd lifecycle, crash recovery and version skew handling between binaries. File leases with pid and heartbeat reclaim survive a crash of any participant, and they need nothing installed beyond the binary.

**One flat semaphore (a count of N mkdir locks).** Rejected because it can't express weight (vitest wants 2..cores-1, oxlint 1..4) or exclusive resources (`port:4318`), and it has no fairness. FIFO tickets with backfill stop a large vitest request from starving behind a stream of small lint steps.

**Spawning `process.execPath` with a JS entry (today's mutation and markdown `runHostEntry`).** Rejected because inside the binary `execPath` is hancrafted itself. External tools go through `proc.which`. Re-entry uses `proc.self`, which is correct under both bun and node.

**promptfoo `exec:` provider instead of a JS shim.** Rejected. The agent provider returns structured output (tool calls, files, metadata) that graders read. A ~20-line embedded `.mjs` shim that relays JSON to `hancrafted eval provider` keeps promptfoo's provider protocol intact and is bun-safe.

**Graders keep importing harness source by relative path.** That is impossible once the harness lives inside a binary. Publishing an npm `eval-kit` package was rejected because the operator is deprecating the npm packages. The kit is instead a fallow-isolated zone (imports only itself) that is materialized per run. The isolation zone is what makes materializing it safe.

**ADR packs stay in `init/assets/core-bundle` and are copied into the root.** Rejected because it leaves two sources of the same 22 ADRs, which is the duplication this consolidation removes. The root `.archgate/adrs/` is the source, and the generated manifest embeds it.

**Keep per-package `.archgate/` scoped by folder.** Rejected. 47 ADRs with eight duplicated topics would carry on, and archgate already scopes by `files:` glob, so one root set loses no precision.

**Rename the shipped pack (drop the H prefix).** Rejected because installed targets carry H* ids. A rename would push every adopter through the retire policy for no behaviour change. Repo-only ADRs get new domains (ARCH, MD, EVAL) instead.

**Route `node:path` through host (markdown's current discipline).** Rejected. posix join/relative/normalize are functions of their arguments, and six wrappers buy nothing. Only `path.resolve` reads ambient cwd, and that is banned outside host.

**Async `Fs`.** Rejected because every caller today is synchronous, and markdown's byte-parity shell depends on ordering that sync calls make trivial.

**An argv library or shared flag parser.** Rejected. `util.parseArgs` is a builtin (host-only), and the grammars disagree: markdown has positional Modules, eval passes arguments through. Pure per-domain parsers already exist.

**Hooks run the compiled binary.** Rejected for local hooks, because a build on every commit is slow and a broken build would lock the author out of committing the fix. Hooks run the same composition from source (`dev.ts`). CI builds the binary and runs `verify verify` plus `verify build` through it. That is the binary-level dogfood.

Open risks (unverified):
- tsgo acceptance of `with { type: 'file' }` needs an ambient `*.md`/`*.json` module declaration in cli. Only runtime was spike-checked.
- oxlint's `no-restricted-imports` pattern support should be confirmed against the pinned version.
- Fallow zone resolution of workspace specifiers has not been tested.
- The tsgo/oxlint thread flags that slots would pass have not been confirmed.
