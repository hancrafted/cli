---
title: 'Candidate 3: twelve packages around a capacity pool'
description: The design that came last, with packages of their own for git, assets and test helpers.
type: report
date: 2026-12-12
---

# hancrafted architecture sketch (candidate 3: kernel + ports + brokerless capacity pool)

Thesis: one tiny `kernel` owns the command contract and the shared ports. A single `host` package is the only place Node builtins appear. Every domain is a package that exports `createXCommand(deps)`. One `cli` package is the only composition root. The machine-wide CPU scheduler is its own package, `capacity`, because verify, eval and mutation all consume it.

## 1. Package graph

```
                          cli  (composition root; main.node.ts | main.bun.ts)
      ┌───────┬───────┬────┴────┬────────┬────────┬───────┬────────┐
      ▼       ▼       ▼         ▼        ▼        ▼       ▼        ▼
  markdown   adr     init     verify    eval   (host) (assets)  (git)
      │       │   ┌───┤ ╲       │ ╲       │ ╲      │       │       │
      │       │   │   │  ╲      │  ╲      │  ╲     │       │       │
      │       ▼   ▼   ▼   ╲     ▼   ╲     ▼   ╲    │       │       │
      │     assets adr  verify capacity git  capacity git   │       │
      │           (contract-only edges)   │          │      │       │
      └───────────┴───────┴─────────┴─────┴──────────┴──────┴───────┴─► kernel  (leaf: types + pure helpers, zero deps)
 testkit ──► kernel   (dev edge: imported only from *.test.ts and scripts)
```

| package | single responsibility | may import |
|---|---|---|
| `kernel` | Command contract, `Termination`, port interfaces, branded paths, flag parser, `Result` helpers. Types and pure code only. | none |
| `host` | Node implementations of the kernel ports (`node:fs`, `child_process`, `os`, `process`). The only package allowed `node:*` and `process`. | kernel |
| `git` | `Git` port implemented over `Proc` (porcelain parsing is pure, spawn is the injected `Proc`); also `gitEnv()` scrubbing from init. | kernel |
| `assets` | `Assets` port adapters: `diskAssets(fs, root)` for dev/tests, `embeddedAssets(fs, table)` for the binary, plus the asset-table generator. Owns the mechanism, not the payloads. | kernel |
| `capacity` | Machine-wide CPU slot pool: lease broker, admission policy, load sampling. | kernel |
| `verify` | Plans, change-kind lanes, step runner, mutation gate, `verify` config. Takes CPU only through `Capacity`. | kernel, capacity, git |
| `markdown` | markdown-harness Core + Modules (frontmatter, body-structure, conformance dev tool). | kernel |
| `adr` | ADR pack catalog (`packs.json`), archgate wrapper (`adr check`, `adr sync`), pack reader. | kernel, assets |
| `init` | Plan (answers to `Action[]`), applier, integration registry, prompts. | kernel, git, assets, adr (contract), verify (contract) |
| `eval` | promptfoo driver, agent adapters (claude, copilot, fake), judge, traces, phoenix export, report. | kernel, git, capacity |
| `testkit` | In-memory `Fs`, scripted `Proc`, fake `Clock`/`Machine`/`Git`/`Assets`. Dev-only. | kernel |
| `cli` | Dispatch table, composition, the two entrypoints. | every package above |

Edge list (source of truth: `architecture/graph.json`; projected to fallow zones, tsconfig references and package.json deps):

```
cli -> kernel host git assets capacity markdown adr init verify eval
init -> kernel git assets adr/contract verify/contract
verify -> kernel capacity git
eval -> kernel git capacity
adr -> kernel assets
markdown -> kernel
git -> kernel   assets -> kernel   capacity -> kernel   host -> kernel   testkit -> kernel
kernel -> (none)
```

Forbidden by construction: a domain importing another domain's non-contract files; anything importing `cli` or `host` except `cli`; `kernel` importing anything; cycles.

Where verify's machine-wide CPU scheduler lives: `packages/capacity`. State is a per-user directory (default `~/.hancrafted/capacity/v1`, override via `Env`), not `<git-common-dir>`, so it spans repos and worktrees. No daemon. Verify, eval and mutation each `acquire()` a lease for their heavy steps. Verify's phase/step orchestration stays in `verify` and never decides how many cores it gets.

## 2. Core types and signatures

### 2.1 Command contract (`kernel/src/command.types.ts`)

```ts
export interface Termination { readonly stdout: string; readonly stderr: string; readonly code: number }

export interface Command {
  readonly name: string;                 // "markdown" | "init" | "eval" | "adr" | "verify"
  readonly summary: string;              // one line for `hancrafted --help`
  run(args: readonly string[]): Promise<Termination>;
}
export type CommandFactory<Deps> = (deps: Deps) => Command;
```

Parity-critical commands (markdown) stay byte-exact because `Termination` is unchanged from U0. A command may stream progress through `Terminal` and still return a final `Termination`.

### 2.2 Shared ports (`kernel/src/ports.types.ts`, owned by kernel because 3+ packages consume each)

```ts
export interface Fs {                       // synchronous on purpose: markdown is fully sync, local fs
  readText(path: string): string;           // throws FsError { code: "ENOENT" | ... }
  readBytes(path: string): Uint8Array;
  stat(path: string): FileStat | undefined;
  list(dir: string): readonly DirEntry[];
  writeText(path: string, text: string, opts?: { mkdirs?: boolean; exclusive?: boolean }): void;
  mkdirs(path: string): void;
  mkdirExclusive(path: string): boolean;    // atomic create-or-fail; the lock primitive
  mkdtemp(prefix: string): string;
  remove(path: string, opts?: { recursive?: boolean }): void;
  rename(from: string, to: string): void;
  symlink(target: string, path: string): void;
  touch(path: string, atMs: number): void;
  realpath(path: string): string;
}

export interface ProcSpec {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly env?: Readonly<Record<string, string>>;   // full replacement when present
  readonly stdin?: string;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
  readonly onOutput?: (chunk: string, stream: "stdout" | "stderr") => void;
}
export interface ProcResult { readonly code: number | null; readonly stdout: string; readonly stderr: string; readonly timedOut: boolean }
export interface Proc { run(spec: ProcSpec): Promise<ProcResult> }   // ANSWERS: spawn failure => code null + reason in stderr; never rejects

export interface Clock { now(): number; sleep(ms: number, signal?: AbortSignal): Promise<void> }

export interface Env {
  cwd(): string;
  get(name: string): string | undefined;
  all(): Readonly<Record<string, string>>;
  platform(): "darwin" | "linux" | "win32";
  homedir(): string;
  tmpdir(): string;
  selfPath(): string;                       // the binary (or node) running us; never used to find other tools
}

export interface Machine { cores(): number; cpuTimes(): readonly CpuTimes[]; pid(): number; isAlive(pid: number): boolean }

export interface Git {
  toplevel(cwd: string): Promise<string | undefined>;
  commonDir(cwd: string): Promise<string | undefined>;
  resolve(cwd: string, ref: string): Promise<string | undefined>;      // ref -> SHA
  mergeBase(cwd: string, a: string, b: string): Promise<string | undefined>;
  changedPaths(cwd: string, since: string): Promise<readonly string[]>;
  branch(cwd: string): Promise<string | undefined>;
  worktrees(cwd: string): Promise<readonly Worktree[]>;
  archive(cwd: string, sha: string, dest: string): Promise<void>;
}

export interface Assets {                   // key = "<package>/<relative path>", e.g. "adr/packs/code/CODE-001.md"
  readText(key: string): string;
  readBytes(key: string): Uint8Array;
  list(prefix: string): readonly string[];
}

export interface Terminal { out(text: string): void; err(text: string): void }
```

Tool discovery is a pure helper in kernel, not a port: `toolPath(root: string, env: Env): readonly string[]` prepends `<root>/node_modules/.bin`. Tools (oxlint, tsgo, fallow, promptfoo, archgate, gh, npm, claude) are spawned through `Proc` by name. Nothing spawns `env.selfPath()` to reach a tool; that fixes the `process.execPath` fallow bug in the binary.

### 2.3 Ports owned by a domain (interface lives with its client)

```ts
// eval/src/core/agent.types.ts  (exists today as evals/harness/ports.ts: survives as-is)
export interface Agent { run(request: AgentRequest): Promise<AgentResult> }   // impls: claude, copilot, fake
export interface TraceStore { /* append/read spans */ }

// init/src/core/prompter.types.ts
export interface Prompter { multiselect<T>(q: Question<T>): Promise<readonly T[]>; confirm(q: string): Promise<boolean> }
// impl: init/src/shell/clack-prompter.impure.ts (@clack/prompts); fake in tests; `--yes` uses `recommendedPrompter`.

// capacity/src/capacity.types.ts  (consumed by verify and eval, faked in their tests)
export interface LeaseRequest {
  readonly label: string;                          // "vitest fast", "claude agent: refine#3"
  readonly slots: { readonly min: number; readonly want: number };
  readonly owner: { readonly repo: string; readonly worktree: string; readonly session?: string };
}
export interface Lease {
  readonly slots: number;                          // granted, min <= slots <= want
  readonly timeoutScale: number;                   // >= 1; replaces today's testTimeout / idle scaling
  release(): void;
}
export interface Capacity {
  acquire(req: LeaseRequest, signal?: AbortSignal): Promise<Lease>;
  snapshot(): Promise<PoolSnapshot>;               // for `verify --status`
}
```

### 2.4 Domain package layout: pure core, impure shell

```
packages/<domain>/
  package.json  tsconfig.json
  src/
    index.ts               public entry: createXCommand + contract re-exports. Nothing else escapes.
    contract.ts            (optional) types/constants other domains may import (e.g. verify PLAN_NAMES)
    command.ts             argv -> use case -> Termination. The only file that builds Termination.
    core/   *.types.ts  *.pure.ts     no ports called, no builtins; imports kernel types only
    shell/  *.impure.ts               calls ports (Fs/Proc/Clock/...); never builtins, never process.*
```

Rules that apply to every package: suffix is the enforced invariant (`.types.ts` | `.pure.ts` | `.impure.ts`, survives from HMOD); `core/` may contain only types/pure files; `shell/` may call ports but may not import another package's shell. Folder names are conventional, not enforced, so markdown keeps its `foundation`/Module tree.

### 2.5 Composition root (`cli/src/compose.ts`)

```ts
export interface Host { fs: Fs; proc: Proc; clock: Clock; env: Env; machine: Machine; terminal: Terminal }

export function compose(host: Host, assets: Assets): readonly Command[] {
  const git = createGit(host.proc);
  const capacity = createCapacity({ fs: host.fs, machine: host.machine, clock: host.clock, env: host.env });
  return [
    createMarkdownCommand({ fs: host.fs }),
    createAdrCommand({ fs: host.fs, proc: host.proc, env: host.env, assets }),
    createInitCommand({ ...pick(host, "fs", "proc", "env", "terminal"), git, assets, prompter: clackPrompter() }),
    createVerifyCommand({ ...pick(host, "fs", "proc", "clock", "env", "terminal"), git, capacity }),
    createEvalCommand({ ...pick(host, "fs", "proc", "clock", "env", "terminal"), git, capacity }),
  ];
}
// main.node.ts: compose(nodeHost(), diskAssets(host.fs, repoRoot)).  main.bun.ts: compose(nodeHost(), embeddedAssets(host.fs, TABLE)).
// dispatch(argv, commands) is the existing 20-line function; it stays in cli.
```

Each `XDeps` is a narrow named interface in the domain (ISP). There is no fat `Context`.

### 2.6 How each command plugs in

- `markdown`: `createMarkdownCommand({fs})` wraps today's `run(argv)`; the `--body/--frontmatter` adapter moves from `cli` into `markdown/src/command.ts`. Only `foundation/lib/platform/node-host.impure.ts` changes (it consumes the `Fs` port instead of `node:fs`). Modules are untouched.
- `init`: `createInitCommand(deps)` runs `detect -> plan -> apply`. `plan` stays pure (`(Ctx, choice) => Action[]`). `apply` is the only executor of the `Action` union and calls `Fs`/`Proc`/`Git`. `Exec` becomes `Proc`. Template payloads live in `packages/init/assets/`; ADR packs come from `adr`'s pack reader through `Assets`.
- `verify`: `createVerifyCommand` handles `verify [plan]`, `verify mutation [--gate]`, `verify --status`. Core: plans, lanes, change-kind, phase graph, step cost model (`{min,want}` slots per step kind). Shell: `execStep` acquires a `Lease`, spawns through `Proc`, passes `--maxWorkers=lease.slots`, scales `testTimeout` by `lease.timeoutScale`, releases in `finally`.
- `eval`: `createEvalCommand` handles `eval <skill> [--ref] [--regrade] [--repo <path>] [-- promptfoo args]`. The runner leases 1 slot per agent run. Promptfoo runs as a child process (it cannot run inside the binary), so `provider.ts` becomes the hidden subcommand `hancrafted eval __provider` that promptfoo invokes through its `exec:` provider.
- `adr`: `createAdrCommand` handles `adr check|sync|list|packs`. `check` runs the target's archgate binary through `Proc`. `sync` materialises packs from `Assets` into `.archgate/adrs`.

### 2.7 Capacity internals (no daemon)

```
capacity/src/core/   admission.pure.ts   admit(pool: PoolState, req, sample: LoadSample, policy): Grant | Wait
                     budget.pure.ts      slotsFor(cores, idle): clamp(floor(cores*idle), 1, cores-1)  (from verify/budget.ts)
                     reap.pure.ts        staleLeases(pool, nowMs, isAlive)
                     fairness.pure.ts    FIFO by ticket, aging so a wide request is not starved
capacity/src/shell/  fs-pool.impure.ts   state under <home>/.hancrafted/capacity/v1/{tickets,leases,admit.lock}
                     sampler.impure.ts   Machine.cpuTimes twice 200 ms apart -> LoadSample
```

Per-owner lease and ticket files are separate files (no shared writer). Only the short admission decision takes the `admit.lock` mkdir mutex (reuse today's `lock.ts` heartbeat/stale logic, already port-injected). Leases heartbeat via `Fs.touch`; a reaper frees leases whose pid is dead (`Machine.isAlive`) or heartbeat is stale. The budget is `cores - reserve` slots shared by all leases machine-wide, so K concurrent verifies cannot sum past it.

## 3. Dependency inversion, cohesion, SOLID, and the abstractions I refused

Concrete:
- DIP: domain code depends on `Fs/Proc/Clock/Git/...` interfaces from `kernel`; `host`/`git` supply them at `cli`. Neither `verify` nor `eval` knows `node:child_process` exists.
- SRP: `host` = Node effects; `git` = git semantics; `assets` = payload access; `capacity` = admission; `verify` = what to run and in what order. Today's `verify/lock.ts` (locking), `budget.ts` (CPU policy), and `scheduler.ts` (ordering) were three concerns in one folder.
- OCP: a new command is a new package plus one line in `compose`. Existing commands do not change. An `eval` agent is a new `Agent` impl, no edit to the runner.
- LSP: every port has a `testkit` fake that passes the same contract tests as the real adapter (`kernel/src/*.contract.test.ts` run against both).
- ISP: ports are 1-13 methods, per-command `XDeps` are `Pick`s of them, nothing receives the whole `Host`.
- Cohesion: payloads and the code that reads them share a package (init templates in `init/assets`, ADR packs in `adr/packs`).

Deliberately NOT abstracted:
1. No `LeaseStore` port in capacity. One impl, exercised through testkit's memory `Fs`; the port would be a mirror of `Fs` calls.
2. No `Logger`, `Config`, `Clock`-free `Random`, or event-bus ports. Output is `Termination`/`Terminal`; config is read through `Fs` by its owner.
3. No `Npm`, `Gh`, `Archgate`, `Promptfoo` ports. They are commands run through `Proc` with plain arg arrays; a wrapper interface would restate argv.
4. No DI container, decorators, or dynamic plugin discovery. `COMMANDS` is a static array built in `compose`.
5. No shared argv framework forced on all commands. `kernel` offers `parseFlags` as an option; markdown keeps its hand-rolled parser byte-for-byte.
6. No `shared`/`utils`/`common` package. Every helper lives with its only consumer or in `kernel` once 3 packages need it.
7. `Fs` is not async. Async would rewrite markdown's whole read path for zero gain on a local disk.
8. No generic Result/Either library. Ports return values or `undefined`; `Proc` answers instead of rejecting.

## 4. Enforcement

| rule | mechanism | planted violation that must go red |
|---|---|---|
| Package edges follow `graph.json` | fallow `boundaries` zones (generated by `scripts/sync-graph.ts`), `boundary-violation: error` | `import "@hancrafted/verify" from "packages/markdown/src/x.ts"` |
| No cycles | fallow `circular-dependencies: error` | make `kernel/src/a.ts` import `capacity` |
| Only package entry is public | fallow zone `publicFiles: [src/index.ts, src/contract.ts]` | `import "@hancrafted/verify/src/core/plans.pure"` from init |
| Edge list, fallow zones, tsconfig `references`, package.json `dependencies` all agree | archgate `ARCH-001.rules.ts` diffing the four projections against `graph.json` | add `"@hancrafted/eval"` to `markdown/package.json` dependencies |
| Undeclared edge fails the typecheck | `tsgo -b` with composite projects and per-package `references` | `import "@hancrafted/git"` in `markdown/src/x.ts` (no reference) |
| Node builtins only in `host` | oxlint `no-restricted-imports` for `node:*` and `fs`, `path`, `child_process`, override `packages/host/**` off | `import { readFileSync } from "node:fs"` in `verify/src/shell/x.impure.ts` |
| No `process`, `Bun`, `import.meta.url` file reads outside host/cli entries | oxlint `no-restricted-globals` (`process`, `Bun`) + archgate ARCH-005 for `import.meta` | `process.cwd()` in `init/src/shell/x.impure.ts` |
| No ambient time/randomness in core or shell | archgate ARCH-005 regex over `Date.now(`, `new Date()`, `Math.random(`, `setTimeout(` outside host | `Date.now()` in `capacity/src/shell/fs-pool.impure.ts` |
| Core is pure | fallow zone `<pkg>-core` allows `<pkg>-core` + `kernel` type-only (`allowTypeOnly`); archgate ARCH-003 checks `core/` holds only `.pure.ts`/`.types.ts` | `import { realpathSync } ...` or an `.impure.ts` file inside `verify/src/core/` |
| Shell never imports another package's shell | fallow zone rule `<pkg>-shell` -> own core/shell + other packages' public entries only | `import "../../capacity/src/shell/fs-pool.impure"` from verify |
| `kernel` stays types + pure | archgate ARCH-003: no `.impure.ts` in `packages/kernel/**`; oxlint no-restricted-imports of anything but relative | create `kernel/src/x.impure.ts` |
| Only `cli` builds commands | fallow zone: `cli` is the only zone allowed `index.ts` of `markdown/adr/init/verify/eval`; knip flags unused exports | `import { createVerifyCommand }` in `init/src/x.ts` |
| Composition root only wires | oxlint `max-lines` 250 and `complexity` 7 on `cli/src/compose.ts`; archgate bans `new` of port adapters outside `cli` and `host` | `new NodeFs()` in `eval/src/command.ts` |
| One machine-wide scheduler | archgate ARCH-006: no `mkdirExclusive`/lock files or `os.cpus`/`--maxWorkers` literals outside `capacity` and `verify/src/shell/exec-step` | `fs.mkdirExclusive(".../test.lock")` in `eval/src/shell/x.impure.ts` |
| Assets only via `Assets` port; `with { type: "file" }` only in the generated table | archgate ARCH-007 + generator staleness check (`gen:assets --check`) | add `assets/x.md` without regenerating `embedded.gen.ts`; or `readFileSync(new URL("./a.json", import.meta.url))` |
| Binary is self-sufficient | `scripts/binary-smoke.ts` in CI: compile, move binary to a temp dir with no repo, run `init --yes` and `adr packs` | delete an entry from the asset table |
| Hooks/CI call the built binary | archgate ARCH-008 over `.husky/*`, `.github/workflows/*` | `npm run verify` in `.husky/pre-push` |
| Clean-code caps (complexity 7, 30 lines/fn, 3 params, depth 3, 250 lines/file) | oxlint (type-aware) | a 31-line function |
| Dead code / unlisted deps | fallow `unused-files`, `unlisted-dependencies` + knip workspaces (`packages/*`) | `import "marked"` in `verify` without declaring it |
| ADR rules, pack manifest consistency | `archgate check` (`hancrafted adr check`) | list a missing id in `packages/adr/packs.json` |
| File suffix classifiers and names | archgate ARCH-003 | a `*.pure.ts` that imports `Fs` runtime or a `.ts` without a classifier suffix |

Order of cheapness: tsc/oxlint (seconds), fallow (seconds), archgate (seconds), knip, then vitest.

## 5. Root `.archgate` ADR set (47 -> 25)

Scope comes from each ADR's `files` frontmatter glob. Ids are fresh; a shipped pack ADR keeps its pack, and `init`'s `retireAdrs` action retires old `H*` ids in targets.

| new id | title | fate | absorbs | scope glob |
|---|---|---|---|---|
| ARCH-001 | Package graph and dependency direction | rewrite | markdown ARCH-008; init HMOD-006, HDEP-003 (+ eval depcruise rules, not ADRs) | `packages/**` |
| ARCH-002 | Ports, adapters and the composition root | new | (init `Exec`, eval `ports.ts` idea) | `packages/*/src/**` |
| ARCH-003 | File classifiers: types, pure, impure, names | merge | markdown ARCH-005, 006, 007; init HMOD-002, 003, 004, 005 | `packages/*/src/**` |
| ARCH-004 | Source layout and public entry | merge | markdown ARCH-004; init HMOD-001 | `packages/*/src/**` |
| ARCH-005 | Effects only through ports | new | (markdown "only foundation touches builtins" generalised) | `packages/*/src/**` minus `host`, `cli/src/main.*` |
| ARCH-006 | One machine-wide capacity pool | new | | `packages/{capacity,verify,eval}/**` |
| ARCH-007 | Embedded assets and the compiled binary | new | | `packages/{assets,cli,init,adr}/**` |
| ARCH-008 | The repo dogfoods its own binary | new | | `.husky/**`, `.github/**`, `package.json` |
| DEP-001 | Dependency admission bar | merge | markdown ARCH-001; eval ARCH-001; init HDEP-001 | `**/package.json` |
| DEP-002 | Version ranges | keep | init HDEP-002 | `**/package.json` |
| ADR-001 | ADR content, layout and body shape | merge | markdown GEN-001; eval GEN-001; init HADR-001, 002, 003 | `.archgate/adrs/*.md` |
| ADR-002 | ADR rules files | keep | init HADR-004 | `.archgate/adrs/*.rules.ts` |
| ADR-003 | Claude-rules symlink | merge | markdown GEN-002; eval GEN-002; init HADR-005 | `.claude/**`, `.archgate/**` |
| CODE-001 | Lint and format toolchain | rewrite (oxlint/oxfmt/fallow/knip/tsgo) | init HCODE-001 | `**` |
| CODE-002 | No suppression directives; codebase hygiene | merge | init HCODE-002; markdown GEN-003 | `packages/**` |
| CODE-003 | Comments | merge | init HCODE-003; eval GEN-006 | `packages/**` |
| CODE-004 | Pointer markers | keep | init HCODE-004 | `packages/**` |
| CODE-005 | Naming (no unit suffixes) | merge | init HCODE-005; eval GEN-007 | `packages/**` |
| CODE-006 | Escalated tech debt | keep | eval GEN-004 | `**` |
| TEST-001 | Test determinism and testing baseline | merge | init HTEST-001; markdown ARCH-003; eval ARCH-003 | `**/*.test.ts` |
| TEST-002 | Test shape | keep | init HTEST-002 | `**/*.test.ts` |
| TEST-003 | Test lanes | keep | init HTEST-003 | `**/*.test.ts`, `vitest.*` |
| MD-001 | Conformance suite and runners | merge | markdown ARCH-002, 009 | `packages/markdown/**` |
| MD-002 | Conformance specification and contract proofs | merge | markdown ARCH-010, 011 | `packages/markdown/**` |
| MD-003 | Module-free contracts | keep | markdown ARCH-012 | `packages/markdown/src/**` |

Dropped (3): eval SKL-001, SKL-002, SKL-003. They govern skill content, which stays in `hancrafted/skills`.

Mapping check: markdown 15 (ARCH-001..012, GEN-001..003) + eval 10 (ARCH-001, 003, GEN-001, 002, 004, 006, 007, SKL-001..003) + init 22 (HADR 5, HCODE 5, HDEP 3, HMOD 6, HTEST 3) = 47. Every one appears above or in the dropped line.

Package-scoped ADRs: ARCH-006, ARCH-007, MD-001..003 (glob to named packages). Everything else is repo-wide but still glob-scoped by file kind.

Packs `init` installs into targets (generic, shipped from `packages/adr/packs.json`, materialised from the root `.archgate/adrs` by `gen:assets`, so there is one copy): `adr` = ADR-001..003; `code` = CODE-001..005; `deps` = DEP-001, 002; `testing` = TEST-001..003; `layout` = ARCH-003, 004. Repo-private (never shipped): ARCH-001, 002, 005..008, CODE-006, MD-*.

## 6. Root tooling layout

Root:
- `package.json` (workspaces `packages/*`, scripts all call `hancrafted ...` or `node scripts/*.ts`), `.nvmrc`, `.npmrc`
- `tsconfig.base.json` (strict, TS 7, `verbatimModuleSyntax`, `allowImportingTsExtensions`), `tsconfig.json` (solution file: `references` to every package)
- `.oxlintrc.json` (type-aware, clean-code caps, `overrides` for `packages/host/**`, `packages/cli/src/main.*`, `**/*.test.ts`), `.oxfmtrc.json`
- `.fallowrc.json` (zones and rules **generated**; hand edits are drift), `knip.json` (workspaces)
- `architecture/graph.json` (the one edge list), `scripts/sync-graph.ts`, `scripts/gen-assets.ts`, `scripts/build-bin.ts`, `scripts/binary-smoke.ts`, `scripts/parity-markdown.ts`
- `.archgate/adrs/` (the 25 ADRs and their `.rules.ts`), `.archgate/rules.d.ts`
- `vitest.config.ts` (projects per package, lanes fast/slow/build), `vitest.setup.ts`
- `harness.config.json` (verify config for this repo), `markdown.config.yaml`
- `.husky/` (calls `dist/hancrafted verify ...`), `.github/workflows/` (builds binary, then runs it on itself), `.claude/` (rules symlinks), `AGENTS.md`, `CLAUDE.md`, `CONTEXT.md`, `LICENSE`

Per package: `package.json` (name, `exports` -> `src/index.ts`[, `src/contract.ts`], `dependencies` = exactly its edges + admitted third-party libs), `tsconfig.json` (`composite`, `references` from graph), `src/`, colocated `*.test.ts`. Optional: `vitest.slow.config.ts` only for `verify` and `eval`; `assets/` for `init`, `adr`; `fixtures/` for markdown.

Deleted from packages: eslint, prettier, dependency-cruiser, tsup configs, per-package `.husky`, `.github`, `.archgate`, `.claude`, `AGENTS.md`, `.lintstagedrc`, `package-lock.json`, `eval/tools/*`, `eval/skills`, `eval/evals/skills` content (kept as fixtures only if a case needs them).

## 7. Migration fit (estimates: guess, from LOC and file structure)

- markdown (~90% as-is): Core, Modules, response/config contracts, conformance and its fixtures untouched. Reshaped: `foundation/lib/platform/node-host.impure.ts` (to the `Fs` port), `cli/cli.ts` (hand argv stays; the `main` stub goes), the `mh` bin, and conformance's `runEntry` (spawns `mh`; it will spawn the compiled `hancrafted markdown`). Gate: parity 12/12 keeps passing.
- init (~55% as-is, ~45% reshaped), 7,994 LOC incl. tests:
  - As-is: integrations (15 pure plan builders), `plan.ts`, `Action` union, `json-merge`, `managed-block`, `append-lines`, `line-endings`, `manifest`, `preset`.
  - Reshaped: `apply.ts` and `exec.ts` (`Proc`/`Fs` instead of node imports), `bundle.ts` (reads `Assets` instead of `import.meta.url`), `detect/facts/git` (to `Git`/`Env`), `prompt-util` (to `Prompter`), `cli.ts` (to `command.ts`).
  - Moved out: `src/verify/*` -> `verify`; `src/mutation/*` -> `verify` (fixes the `execPath` bug); `git-env.ts` and git helpers -> `git`.
  - Verify specifically: core (`plans`, `change-kind`, `load`, `config`, `types`, `scheduler`, `preflight`) survives ~85%; `budget.ts` moves into `capacity` core; `lock.ts` and `test-lock.ts` are replaced by `capacity` (their `LockPorts` shape was already the right seam); `exec-step`, `git-facts`, `checkout-facts`, `read-config` are shell files rewritten onto ports.
- eval (~75% as-is): `evals/harness` already has `ports.ts`, `*.pure.ts`, adapters, trace store, phoenix, report; they keep their shape. Reshaped: `process.ts` -> `Proc`, `workspace`/`git-environment` -> `Git`, `provider.ts` -> hidden `eval __provider` exec provider, `promptfoo/cli.ts` -> `command.ts` plus `--repo`. Dropped: `tools/verify`, `tools/lint`, eslint/depcruise config, SKL ADRs, skill content.
- New code, not migrated: `kernel`, `host`, `testkit`, `capacity`, `assets`, `adr` wrapper, `compose`, `sync-graph`, `gen-assets`.

Suggested order (matches the U-list): U1 kernel+host+graph/enforcement scaffolding with markdown ported, then capacity+verify (U2), then init split (U3), adr (U4), eval (U5).
