# End-of-U3 quality pass: findings

These findings come from the end-of-U3 pass, run at a02bfce. That pass was one fresh-repo drive of the built binary, plus a bug review and a code-quality review for each of verify, slots, adr and init.

The full reports are in the session scratchpad, in `thermos/*.md` and `e2e/`. That folder is not durable, so this file keeps every finding that is acted on.

Tags: E = e2e drive, VB/VQ = verify bugs/quality, SB/SQ = slots, AB/AQ = adr, IB/IQ = init. "Confirmed" means reproduced or traced.

## Tier 1: a fresh project's commit or push fails (golden path)

| id | finding | owner | src |
|---|---|---|---|
| T1.1 | The snapshot preflight reports `hooks-not-installed` on every husky-9 repo, because the relative `core.hooksPath=.husky/_` is resolved inside the snapshot worktree, where it does not exist. | verify `checkout-facts.impure.ts` `hooksFolder`, `hook.impure.ts:47` | E D1 |
| T1.2 | `check:docs` calls `mh`, which is not installed, so the docs step fails every commit. | eval `skills/drive/scripts/setup/setup.pure.ts:176`, `preflight.pure.ts:18`, plus a skills-lock pin bump | E D2 |
| T1.3 | knip reports `hancrafted` as an unlisted binary, so the first push and CI `static` fail. | init `knip-template.pure.ts` | E D3 |
| T1.4 | A generated `.ts` import fails tsc with TS5097, and the missing `"type":"module"` triggers a Vite warning. | init `build-plan.pure.ts` TSCONFIG, `package-json.pure.ts` | E D7 |
| T1.5 | A repo with no merge-base runs the slow-test step without `--passWithNoTests`, so the first push fails. | verify `plans.pure.ts:98` | VB5 |
| T1.6 | Under lint-staged, `git commit -a` and `git commit <paths>` always fail, because the prepare step drops `GIT_INDEX_FILE`. | verify `exec-step.impure.ts:43` | VB1 |

## Tier 2: a correct commit or push fails, or a gate passes over nothing

| id | finding | owner | src |
|---|---|---|---|
| T2.1 | One verify run can delete another's worktree, because the `ps lstart` identity follows TZ and a failed `ps` counts as dead. | verify `worktree.impure.ts:20-35`, `snapshot.pure.ts:67` | VB2 |
| T2.2 | With `CI` set in a local shell, a commit or push fails on a budget breach and the timeout scale is pinned to 1. | verify `budget-breach.pure.ts:4`, `unbounded-pool.impure.ts:12` | VB3 |
| T2.3 | An `.md`-only change skips vitest, yet pack ADR markdown is read by tests. | verify `plans.pure.ts:177-181` | VB6 |
| T2.4 | A malformed `harness.config.json` silently becomes `{}`, in verify and in every pack rule, and rules that govern zero files pass silently. | verify `config.impure.ts:26`, pack rules `readConfigOrEmpty` | VQ5, AB3 |
| T2.5 | An error while removing a worktree turns a pass into a failure, and one stuck worktree blocks every commit on the machine. | verify worktree cleanup | VB low |

## Tier 3: data loss or a broken first run

| id | finding | owner | src |
|---|---|---|---|
| T3.1 | `adr sync` deletes a target's own ADR in a reserved domain that the packs do not ship, and labels it "retired". | adr `retire.pure.ts:15`, `packs.json` projectOwned | AB1 |
| T3.2 | `adr sync` deletes, with `rm -rf`, anything at a `.claude/rules` link path that is not a symlink. | adr `apply.impure.ts:11-15` | AB2 |
| T3.3 | On an existing repo, `init` overwrites package.json scripts and CI and tool configs, and never checks for a clean tree. | init `package-json.pure.ts:10`, overwrite flags, guard | IB2 |
| T3.4 | `init` is not atomic or resumable: after a failure the re-run is refused as brownfield, and there is no `--force`. | init `apply.impure.ts`, `guard.pure.ts` | IB1, E D5 |
| T3.5 | `init` without `--yes` and without a tty spins at 100% CPU forever. | init `init-command.impure.ts` gatherAnswers, `prompt/ask.impure.ts` | E D4 |
| T3.6 | `init` and `adr sync` plan the ADR files differently: init ignores `unscopedLinks`, builds link paths by hand and merges config another way. | init `integrations/archgate.pure.ts` vs adr `planSync` | AQ1 |

## Tier 4: the slot pool (only matters with the pool on, which it must be before the K=16 run)

| id | finding | owner | src |
|---|---|---|---|
| T4.1 | Push and commit priority is looked up from the display label, which the hook renames, so pre-push asks at `other`. Fix: add `Plan.name`. | verify `cpu-request.pure.ts:7`, `hook.impure.ts:75` | VQ1, VB8 |
| T4.2 | A reclaimed lease is resurrected by the heartbeat after a suspend, so the pool can hold up to 2x its capacity. | slots `admission.impure.ts:38-44` | SB1 |
| T4.3 | The head of the queue can be passed over forever, because each process decides with its own capacity and idle reading. | slots `grant.pure.ts:61-68` | SB2 |
| T4.4 | A ticket that fails to decode waits forever, and a re-filed ticket always waits one extra poll. | slots `record-codec.pure.ts`, `admission.impure.ts:80` | SB3, SQ3 |
| T4.5 | The mutation child lease can deadlock under its parent's lease at capacity 4 or less. | verify `mutation.impure.ts:22` | VQ6 |
| T4.6 | A single test step takes all 15 slots and blocks every other class, which is the likely cause of the measured 14-25% cost. | slots `grant.pure.ts:56`, verify `cpu-request.pure.ts:18` | SB note |

## Tier 5: friction and output

- **CLI surface:** per-command `--help` exits 2, there is no `--version`, and `markdown` says `mh` in its help and errors (E D9).
- **Hooks and `init` output:** the hooks need `hancrafted` on PATH and nothing says so (E D6). `init` hard-stops on a non-GitHub remote with the message "other" (E D8). `init` prints each notice 3 times (E D11, IQ3). Its closing hint `archgate plugin install` needs `npx`.
- **Outside a repo:** `verify` and `adr check` give the wrong diagnosis outside a git repo (E D10).
- **Generated CI:** it downloads the binary with no checksum check (IB3). The URL stays a placeholder until U7.
- **Generated settings:** the archgate agent and plugin are enabled even when archgate is deselected (IB7).
- **Generated repo:** `git init` has no `-b main` (IB9). The typescript@7 bump misses packages that need the compiler API (IB6).
- **Windows:** file links created as junctions break (IB5, AB2).
- **HDEP-002:** it misreads pnpm, yarn and bun workspaces (AB5).
- **packageGlob:** it only understands a whole-segment `*` (AB4).

## Tier 6: structure (code-quality reviews)

- **verify:** one `PLANS` spec table replaces 6 per-plan switches (VQ2). The manual and hook paths become one `gateAt` (VQ3). `Changes` becomes a tagged union (VQ4).
- **slots:** a self-contained `mutex/` folder ends the two-way import between `pool/` and `store/` (SQ1). Fold `PoolContext` into closure state (SQ2). Use one heartbeat (SQ6).
- **adr:** ship a `rule-context.testing.ts` and amend HADR-004 §1.2, which saves about 1.2k test lines (AQ2). HCODE-003 uses `ctx.ast` comments instead of its hand-written tokenizer (AQ3). Lint and fallow cover `packages/adr/packs` (AQ4).
- **init:** delete the dry-run apply mode, which no production path reaches (IQ1). One `PlanInput` (IQ2). One action `DESCRIBE` table (IQ3). Merge the integration and template pairs (IQ4). Move test-only code out of `src` (IQ6).
