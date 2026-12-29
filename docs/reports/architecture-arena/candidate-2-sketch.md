---
title: 'Candidate 2: ten packages in three layers'
description: The runner-up, with three shared ports and direct file access in each domain.
type: report
date: 2026-12-12
---

# hancrafted monorepo: architecture sketch (candidate 2)

Shape in one line: **ten workspace packages in three layers; domains are functional-core/imperative-shell and
receive three shared ports (processes, cpu, assets) from one composition root; everything else stays a plain
function.** Labels: `[read]` = seen in the code, `[inferred]` = tool behaviour I did not run.

## 1. Package graph

```
layer 3  composition      cli ───────────────────────────────────────────────┐ imports everything below
                           │                                                  │
layer 2  domains      markdown   verify   init ──► adr   eval                 │ one command each
                           │        │       │        │      │                 │
layer 1  adapters          │        │       │        │      │   host  governor  assets   (implement ports)
                           ▼        ▼       ▼        ▼      ▼     ▼      ▼        ▼
layer 0  contract     kernel  (Command contract, 3 shared ports, test doubles; types + pure only)
```

| package | single responsibility | runtime deps |
|---|---|---|
| `kernel` | The command contract and the ports that >=2 packages consume. Types and pure helpers, no builtins. | none |
| `host` | Node adapters for `Processes`, stdin, output, env. Only place that spawns or reads `process.*`. | none |
| `governor` | Machine-wide CPU slot pool (`CpuGovernor` impl). **This is where verify's machine-wide scheduler lives.** | none |
| `assets` | Files embedded in the binary (`Assets` impl): generated `with {type:'file'}` index + a disk twin for Node. | none |
| `markdown` | Check/query/audit/assess a markdown corpus against its config. | marked, yaml |
| `verify` | Plan gates for a repo (phases, lanes, change kind, budget) and run them under CPU leases. Owns `mutation`. | none |
| `adr` | ADR pack manifest (select, retire) and the archgate wrapper. | none |
| `init` | Detect facts, plan `Action[]`, apply them to a target project. | @clack/prompts |
| `eval` | Run a skill's promptfoo evals at a git ref against any repo; agents, judge, traces, report. | OTel libs |
| `cli` | Composition root: registry, dispatch, wiring, `main`. No domain logic. | none |

Edge list (complete; anything absent is forbidden):

```
host, governor, assets, markdown, verify, adr, eval  ->  kernel
init                                                 ->  kernel, adr          (the only domain->domain edge)
cli                                                  ->  every package
*.test.ts                                            ->  own package, kernel, kernel/testing, host (slow lane only)
```

- No domain imports `host`, `governor` or `assets`; they see the port types in `kernel` and get instances from `cli`.
- `init -> adr` exists because pack selection (`selectPacks`, `retire`) is ADR knowledge that the installer must
  call; the alternative (a callback port for one pure function) is worse. Imports go through `adr`'s entry only.
- Inside every domain package: `core/` -> `core/`, kernel types. `shell/` -> `core/`, kernel. `command.ts` -> both.

Governor placement, concretely: `packages/governor` owns the state directory
`~/Library/Caches/hancrafted/governor/` (override `HANCRAFTED_GOVERNOR_DIR`), one **directory per CPU slot**
(`slots/00 … slots/<cores-2>`), taken by atomic `mkdir` with `owner.json` + heartbeat (init's `lock.ts` generalised
from 1 lock to N [read]). No daemon, no shared ledger file: each slot is its own unit, so there is nothing to
serialize. `verify`, `verify mutation` and `eval` all lease from it, across repos and worktrees.

## 2. Core types and signatures

### 2.1 Command contract (`kernel/src/command.types.ts`)

```ts
export type ExitCode = 0 | 1 | 2;                    // 0 ok · 1 gate red or failure · 2 usage error

export interface Invocation {
  readonly argv: readonly string[];                  // after the command name
  readonly cwd: string;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly interactive: boolean;                     // stdin and stdout are TTYs
  readStdin(): Promise<string>;                      // pre-push refs, piped config
}
export interface Output { out(text: string): void; err(text: string): void }   // streaming, not buffered

export interface Command {
  readonly name: string;
  readonly summary: string;
  run(invocation: Invocation, output: Output): Promise<ExitCode>;
}
```

Today's `run(argv) => Termination{stdout,stderr,code}` [read] is replaced: `verify` prints for minutes, `init`
prompts, `eval` streams. A buffered result cannot carry those. Markdown's `Termination` adapts in three lines and
stays byte-identical. `cwd`/`env`/stdin arrive as data so no domain reads `process.*`.

### 2.2 Shared ports (`kernel/src/ports.types.ts`), implemented in layer 1

```ts
/** Every external program the binary drives, by name. Paths are host's business. */
export type Tool =
  | 'git' | 'gh' | 'npm' | 'npx' | 'node' | 'archgate' | 'promptfoo' | 'claude' | 'copilot'
  | 'self'                                           // hancrafted itself: the binary, or `node main.ts` in dev
  | { readonly repoBin: string };                    // <cwd>/node_modules/.bin/<name>: oxlint, tsgo, vitest, fallow…

export interface ProcessRequest {
  readonly tool: Tool; readonly args: readonly string[]; readonly cwd: string;
  readonly env?: Readonly<Record<string, string | undefined>>;   // explicit; nothing inherited implicitly
  readonly stdin?: string; readonly timeoutMilliseconds?: number;
  readonly onOutput?: (chunk: string) => void;       // live passthrough for showOutput steps
}
export interface ProcessResult { stdout: string; stderr: string; exitCode: number; timedOut: boolean; milliseconds: number }
export interface Processes {                         // impl: host (eval's process.ts promoted: group SIGTERM→SIGKILL)
  run(request: ProcessRequest): Promise<ProcessResult>;
  has(tool: Tool, cwd: string): boolean;             // replaces verify's diskCapabilities for `bin`
}

export interface LeaseRequest { readonly label: string; readonly min: number; readonly max: number }
export interface Lease { readonly slots: number; readonly loadFactor: number; release(): Promise<void> }
export interface CpuGovernor { lease(request: LeaseRequest): Promise<Lease> }   // impl: governor

export type AssetPath = string & { readonly __brand: 'AssetPath' };            // posix, relative to asset root
export interface Assets { text(path: AssetPath): string; list(prefix: string): readonly AssetPath[] }  // impl: assets
```

`kernel/src/testing/` (subpath export, tests only): `scriptedProcesses(table)`, `fixedGovernor(slots)`,
`memoryOutput()`, `memoryAssets(record)`. One set of doubles instead of one per domain.

### 2.3 Port ownership rule

| port | owner | implemented in | why there |
|---|---|---|---|
| `Command`, `Invocation`, `Output` | kernel | domains / cli | the contract every package meets |
| `Processes` | kernel | host | 5 consumers; fixes `process.execPath` once (`self`, `node`) |
| `CpuGovernor` | kernel | governor | 2 consumers (verify incl. mutation, eval) |
| `Assets` | kernel | assets | 2 consumers (init, adr), 2 real impls (bunfs, disk) |
| `Agent`, `TraceStore` | eval core [read: ports.ts] | eval shell | one consumer |
| `Prompter` | init core | init shell (@clack) | one consumer |
| `Capabilities`, change/checkout facts readers | verify core [read] | verify shell | one consumer |
| `PoolFs`, `LockPorts{now,sleep,isAlive}` | governor core [read: lock.ts] | governor shell | one consumer |
| `HostRead`, `HostEntry` | markdown foundation [read] | markdown `node-host.impure.ts` | one consumer |

Rule: **a port with one consumer is declared in that consumer's `core/`; a port moves to kernel only when a
second package consumes it.** Clock is `now: () => number`, a parameter, not an interface.

### 2.4 Layout of a domain package (pure core, impure shell)

```
packages/verify/
  package.json            name @hancrafted/verify · exports { ".": "./src/index.ts" } · deps = allowed edges
  src/
    index.ts              the only entry: createVerifyCommand + public types. No logic.
    command.ts            argv -> core -> output. Parses flags, picks the plan, maps result to ExitCode.
    core/                 *.pure.ts, *.types.ts only. Data in, data out. Declares single-consumer ports.
      plans.pure.ts  change-kind.pure.ts  budget.pure.ts  load.pure.ts  preflight.pure.ts  schedule.pure.ts
    shell/                *.impure.ts only. node:fs/path allowed; spawning only through Processes.
      run-step.impure.ts  git-facts.impure.ts  checkout-facts.impure.ts  read-config.impure.ts
    mutation/             sub-area: may import core/, never the reverse (today's zone rule kept)
```

Every domain exports one factory whose parameter type is the exact ports it needs (interface segregation):

```ts
// packages/verify/src/index.ts
export interface VerifyPorts { readonly processes: Processes; readonly cpu: CpuGovernor }
export function createVerifyCommand(ports: VerifyPorts): Command;
// packages/markdown/src/index.ts     — needs nothing; keeps its own sync host gate
export const markdownCommand: Command;
// packages/init/src/index.ts
export interface InitPorts { readonly processes: Processes; readonly assets: Assets }
export function createInitCommand(ports: InitPorts): Command;
// packages/adr/src/index.ts
export interface AdrPorts { readonly processes: Processes; readonly assets: Assets }
export function createAdrCommand(ports: AdrPorts): Command;
export function selectPacks(manifest: PackManifest, chosen: readonly PackId[]): readonly PackFile[];   // used by init
// packages/eval/src/index.ts
export interface EvalPorts { readonly processes: Processes; readonly cpu: CpuGovernor; readonly assets: Assets }
export function createEvalCommand(ports: EvalPorts): Command;
```

### 2.5 Composition root (`packages/cli/src`)

```ts
// registry.ts — the only file that names every domain. Lazy so `markdown check` in a hook never loads OTel.
export interface Entry { readonly name: string; readonly summary: string; load(): Promise<Command> }
export function registry(host: Host, assets: Assets): readonly Entry[] {
  const cpu = createGovernor({ env: host.env, now: Date.now });
  const { processes } = host;
  return [
    { name: 'markdown', summary: '…', load: async () => (await import('@hancrafted/markdown')).markdownCommand },
    { name: 'init',     summary: '…', load: async () => (await import('@hancrafted/init')).createInitCommand({ processes, assets }) },
    { name: 'eval',     summary: '…', load: async () => (await import('@hancrafted/eval')).createEvalCommand({ processes, cpu, assets }) },
    { name: 'adr',      summary: '…', load: async () => (await import('@hancrafted/adr')).createAdrCommand({ processes, assets }) },
    { name: 'verify',   summary: '…', load: async () => (await import('@hancrafted/verify')).createVerifyCommand({ processes, cpu }) },
  ];
}
// dispatch.pure.ts
export function resolve(entries: readonly Entry[], argv: readonly string[]): { entry: Entry; rest: readonly string[] } | { usage: string; code: 0 | 2 };
// main.bun.ts  (compiled entry)   createNodeHost({ self: [process.execPath] })      + embeddedAssets()
// main.node.ts (dev/test entry)   createNodeHost({ self: ['node', import.meta.filename] }) + diskAssets(repoRoot)
```

Two mains are the whole binary/dev difference: which `self` and which `Assets`. Nothing else knows it is compiled.

### 2.6 How each command plugs in

| command | core (pure) | shell (impure) | ports |
|---|---|---|---|
| `markdown check\|query\|audit\|assess [--body\|--frontmatter]` | existing Core/Modules | existing `node-host.impure.ts` | none |
| `init [--yes] [render <out>]` | `detect→Facts`, `plan(Answers,Facts)→Action[]`, 15 integrations | `apply(Action[])`, facts readers, prompts | processes, assets |
| `adr check\|packs\|sync` | manifest, `selectPacks`, retire policy | archgate runner, pack writer | processes, assets |
| `verify <plan> [--dry-run]`, `verify mutation [--gate]` | plans, lanes, change kind, budget, `schedule` | step runner, git/checkout facts, config | processes, cpu |
| `eval <skill> [--repo] [--ref] [--regrade]`, hidden `eval __provider`, `eval __judge` | args, spans, report, proof, replay | workspace, agents, OTLP receiver, phoenix | processes, cpu, assets |

**verify + governor.** `Step` loses `testLock` and `test`; it gains `cpu: 'light' | 'heavy'`. Every step leases:
light = `{min:1,max:1}`, heavy = `{min:2,max:cores-1}`. The scheduler passes `lease.slots` to `--maxWorkers` and
`lease.loadFactor` to `testTimeout` (today's `load.ts` maths kept [read]).

```ts
// governor/src/core/pool.pure.ts
export interface PoolSnapshot { slots: readonly SlotState[]; queue: readonly Ticket[]; idleCores: number; now: number }
export type Decision =
  | { kind: 'take'; slots: readonly SlotId[] }        // head of queue and >= min free
  | { kind: 'reclaim'; slots: readonly SlotId[] }     // owner dead or heartbeat stale
  | { kind: 'wait' };
export function decide(snapshot: PoolSnapshot, ticket: Ticket, request: LeaseRequest): Decision;
// governor/src/index.ts
export function createGovernor(options: { env: Env; now: () => number; fs?: PoolFs }): CpuGovernor;
```

Protocol: write a ticket file (`queue/<time>-<pid>`), poll; only the oldest live ticket may take (FIFO, no
starvation of big requests); take all-or-release to avoid hold-and-wait; grant = `min(taken, floor(cores*idle))`
so load from non-hancrafted processes still counts. A child inherits `HANCRAFTED_LEASE=<slots>`; a nested
`lease()` under that variable returns a sub-lease without touching the pool, so `verify -> hancrafted verify
mutation` cannot deadlock. `CI=1` returns `cores-1` ungoverned. **Unverified: the pool's behaviour under K
concurrent runs is U2's measured gate, not something this sketch proves.**

**eval + promptfoo.** promptfoo loads a provider from a file path, and the binary has no `.ts` on disk. The
provider becomes a hidden subcommand with a JSON stdin/stdout contract; a ~20-line `.mjs` shim (an embedded
asset, written to the run's temp dir) forwards `callApi` to `self eval __provider`. **Needs a spike before U5.**

## 3. Dependency inversion, cohesion, SOLID, and where I stopped

- **DIP.** Domains name tools (`'git'`, `{repoBin:'vitest'}`), never paths or `child_process`. `host` depends on
  kernel, domains depend on kernel, only `cli` sees both. The `process.execPath` bug in mutation [read] and in
  markdown's conformance runner [read] has one fix site: `host`'s resolution of `self` and `node`.
- **SRP / cohesion.** `init` today holds four things (installer, verify, mutation, pack manifest) [read]; each
  gets one home. `governor` is separate from `verify` because leasing has a second consumer and its own state.
- **OCP.** A new command is one package plus one `Entry` line. A new integration is one folder plus one registry
  row in `init` (unchanged). A new gate step is data in `plans.pure.ts`.
- **LSP.** Every port has two live implementations that tests swap: host/scripted, governor/fixed, bunfs/disk.
- **ISP.** `VerifyPorts` has two members, `markdown` has none. No `Host` god-object crosses into a domain.

Deliberately **not** abstracted:

1. **No `FileSystem` port.** Init, verify, eval and governor each use a different slice of `node:fs`; a shared
   interface would be twenty methods wide. The core gets facts (`Facts`, `CheckoutFacts`, `Changes`) and returns
   decisions (`Action[]`, `Plan`, `Decision`); shells do fs directly and are tested on temp dirs, as today.
2. **No `Git` port.** Three consumers ask git three unrelated questions. Each shell calls
   `processes.run({tool:'git'})` and parses with a pure function.
3. **No `Clock`/`Env` interfaces.** `now: () => number` and `Invocation.env` are parameters.
4. **Markdown is not ported onto `Processes` or async.** It is synchronous, parity-proven, and already has one
   gate file. Forcing ports through it buys nothing and risks the byte-parity gate.
5. **No CLI framework, no plugin discovery, no DI container.** Five commands, one array.
6. **No shared flag parser** until a third command duplicates one.
7. **No TS project references.** One root program; boundaries belong to fallow (section 4).
8. **Init integrations stay in `init`**, not one per owning domain: they are templates for third-party tools.

## 4. Enforcement

Single source of truth for the graph: `harness.config.json` `zoneGlobs` at the root. `hancrafted init` already
generates fallow zones from it [read: integrations/fallow/zones.ts], so the repo dogfoods that generator.

| # | rule | check | planted violation that must go red |
|---|---|---|---|
| 1 | Package edges = the edge list | fallow `boundary-violation`, zones per package | `import '@hancrafted/host'` in `verify/src/shell/run-step.impure.ts` |
| 2 | `core/` imports only `core/` + kernel | fallow zones `<pkg>-core`, `<pkg>-shell` | `import '../shell/git-facts.impure.ts'` in `verify/src/core/plans.pure.ts` |
| 3 | Every file is in a zone | fallow `coverage.requireAllFiles` | add `packages/verify/src/util.ts` matching no zone glob |
| 4 | No cycles | fallow `circular-dependencies` | `adr/src/index.ts` imports `@hancrafted/init` |
| 5 | Cross-package imports hit entries only | `exports: {".": …}` + tsgo `nodenext` (TS2307) | `import '@hancrafted/verify/src/core/plans.pure.ts'` in cli |
| 6 | No relative escape from a package | archgate `CLI-001.rules.ts` (specifier climbs past package root) | `import '../../adr/src/core/manifest.pure.ts'` in init |
| 7 | `package.json` deps match the edge list | archgate `CLI-001.rules.ts` reads `zoneGlobs` | add `"@hancrafted/eval": "*"` to `verify/package.json` |
| 8 | `node:*` / `bun:*` only in `*.impure.ts` | oxlint `no-restricted-imports` override on non-impure globs | `import 'node:fs'` in `init/src/core/plan.pure.ts` |
| 9 | Pure files: no clock, random, `process.`, impure import | archgate `HMOD-004.rules.ts` (exists) | `Date.now()` in `governor/src/core/pool.pure.ts` |
| 10 | `node:child_process` only in `host` and markdown's gate | oxlint `no-restricted-imports` `paths`, two-file exemption | `import { spawn } from 'node:child_process'` in `eval/src/shell/agent.impure.ts` |
| 11 | `process.execPath/argv/exit/cwd/env` only in `host` and `cli/src/main.*.ts` | archgate `CLI-003.rules.ts` | `process.execPath` in `verify/src/mutation/command.ts` |
| 12 | `with { type: 'file' }` only in `assets/src/embedded.gen.impure.ts`, and it is fresh | archgate `CLI-004.rules.ts` + `gen-assets --check` step | add an ADR under `.archgate/adrs/` without regenerating |
| 13 | Third-party runtime deps are on the admission list | archgate `HDEP-001.rules.ts` (new rules file) | add `"commander"` to `cli/package.json` dependencies |
| 14 | Registry is complete and names are unique | vitest contract test in `cli` + `satisfies readonly Entry[]` | delete the `verify` entry |
| 15 | No dead files, exports, deps | knip (workspaces); fallow `unused-*` stay off | export an unused function from `kernel` |
| 16 | Size and complexity caps | oxlint (7 / 30 lines / 3 params / depth 3 / 250 lines) | a 31-line function |
| 17 | Binary equals dev behaviour | `parity-*` scripts as `verify` extra steps, slow lane | change one byte of `markdown check` output |

`[inferred]`: oxlint's `no-restricted-imports` accepts `patterns` in per-glob overrides, and fallow resolves
workspace package names to zones. Both get a planted-red proof in U1 before anything relies on them; rule 6/7's
archgate rule is the fallback for either.

## 5. Root `.archgate` ADR set

Principle: the H-packs that `init` installs are the generic law and win every overlap; the root
`.archgate/adrs/H*` files **are** the pack source that `assets` embeds (the `init/assets/core-bundle` copy is
deleted). Repo-specific decisions get their own prefix and never enter a pack. Result: 47 -> 35.

**Generic packs (22, all repo-wide `packages/**`, shipped to targets), kept under their ids:**

| id | title | fate | absorbs |
|---|---|---|---|
| HADR-001..004 | ADR content, layout, body shape, rules files | keep | markdown GEN-001, eval GEN-001 |
| HADR-005 | ADR symlink to Claude rules | keep | markdown GEN-002, eval GEN-002 |
| HCODE-001 | Lint and format toolchain | keep | |
| HCODE-002 | No suppression directives | keep | markdown GEN-003 (suppression half) |
| HCODE-003 | Comments | keep | eval GEN-006 |
| HCODE-004 | Pointer markers | keep | |
| HCODE-005 | Naming | keep | eval GEN-007 |
| HDEP-001 | Dependency admission bar | merge, gains `.rules.ts` (rule 13) | markdown ARCH-001, eval ARCH-001 |
| HDEP-002 | Version ranges | keep | |
| HDEP-003 | Dependency graph base | keep | |
| HMOD-001 | Source layout | rewrite: Package = workspace package or `src/packages/*`; `core/`, `shell/` named | markdown ARCH-004 |
| HMOD-002 | File classifiers and names | keep | markdown ARCH-004 (names half) |
| HMOD-003 / 004 / 005 | Types / pure / impure classifier | keep | markdown ARCH-005 / 006 / 007 |
| HMOD-006 | Package boundaries | merge | markdown ARCH-008 (generic half) |
| HTEST-001..003 | Determinism, shape, lanes | keep | markdown ARCH-003, eval ARCH-003 |

**New, monorepo-scoped (6):**

| id | title | files glob |
|---|---|---|
| CLI-001 | Package graph and dependency direction | `packages/*/package.json`, `packages/*/src/**`, `harness.config.json` |
| CLI-002 | Command contract and composition root | `packages/kernel/**`, `packages/cli/**`, `packages/*/src/index.ts` |
| CLI-003 | Port ownership and host access | `packages/*/src/**` |
| CLI-004 | Embedded assets and external tools | `packages/assets/**`, `packages/host/**` |
| CLI-005 | Machine-wide CPU governor (slot pool protocol) | `packages/governor/**`, `packages/verify/src/core/plans.pure.ts` |
| CLI-006 | Dogfood: this repo's gates run the binary it builds | `.husky/**`, `.github/**`, `package.json` |

**Package-scoped (7):**

| id | title | fate (from) | files glob |
|---|---|---|---|
| MD-001 | Conformance suite | keep (markdown ARCH-002) | `packages/markdown/**` |
| MD-002 | Core, Modules and the single host gate | rewrite (markdown ARCH-008 specific half; depcruise -> fallow) | `packages/markdown/src/**` |
| MD-003 | Conformance runners | keep (ARCH-009) | `packages/markdown/src/packages/conformance/**` |
| MD-004 | Conformance specification | keep (ARCH-010) | `packages/markdown/{fixtures,docs}/**` |
| MD-005 | Conformance contract proofs | keep (ARCH-011) | `packages/markdown/src/packages/conformance/**` |
| MD-006 | Module-free contracts | keep (ARCH-012) | `packages/markdown/src/packages/{config,response}-contract/**` |
| EVAL-001 | Harness core is vendor-free; only adapters touch promptfoo, claude, copilot, OTel | new (from depcruise rules) | `packages/eval/src/**` |

**Fate of all 47:**

- markdown (15): ARCH-001→HDEP-001 · 002→MD-001 · 003→HTEST · 004→HMOD-001/002 · 005→HMOD-003 · 006→HMOD-004 ·
  007→HMOD-005 · 008→HMOD-006 + MD-002 · 009→MD-003 · 010→MD-004 · 011→MD-005 · 012→MD-006 · GEN-001→HADR-001..004 ·
  GEN-002→HADR-005 · GEN-003→HCODE-002 (admission-test half dropped: it governed a skill collection).
- init (22): all kept; HDEP-001 and HMOD-006 merged-into, HMOD-001 rewritten.
- eval (10): ARCH-001→HDEP-001 · ARCH-003→HTEST · GEN-001→HADR · GEN-002→HADR-005 · GEN-006→HCODE-003 ·
  GEN-007→HCODE-005 · GEN-004 escalated tech debt → **drop here** (its globs are `skills/*/scripts`, `tools`,
  `.github` [read]; reconsider as a pack ADR later) · SKL-001..003 → **drop**, they move to hancrafted/skills.

## 6. Root tooling layout

| root (one copy) | per package |
|---|---|
| `package.json` (workspaces `packages/*`, scripts call `hancrafted verify <plan>`) | `package.json` (name, `exports`, deps = edges + admitted third-party) |
| `tsconfig.json` (one program, `nodenext`, `noEmit`, includes `packages/*/src`, `scripts`) | `README.md` |
| `.oxlintrc.json` (caps + per-glob overrides for rules 8, 10), `.oxfmtrc.json` | `fixtures/` (markdown), promptfoo shim + templates (eval) |
| `.fallowrc.json` (zones generated from `harness.config.json`) | nothing else: no tsconfig, lint, vitest, knip or ADR folder |
| `knip.json` (workspaces), `vitest.config.ts` (projects `packages/*`), `vitest.slow.config.ts`, `vitest.mutation.config.ts` | |
| `harness.config.json` (zoneGlobs, sourceGlobs, extraVerifySteps: `gen-assets --check`, parity scripts) | |
| `markdown-harness.config.yaml`, `AGENTS.md` (+ `CLAUDE.md` symlink), `.claude/rules` -> ADR symlinks | |
| `.archgate/` (adrs, lint, `rules.d.ts`), `.husky/` (hooks call `dist/hancrafted verify commit\|push`), `.github/workflows` | |
| `scripts/` (`gen-assets.ts`, `parity-*.ts`, `classify-files.ts` codemod), `dist/` (ignored) | |

Bootstrap order for dogfood: hooks run `dist/hancrafted` if it is newer than `packages/**`, else
`node packages/cli/src/main.node.ts`; CI always builds first. Same code path either way (section 2.5).

## 7. Migration fit

| source | survives as-is | reshaped | deleted |
|---|---|---|---|
| **markdown** (~95% as-is) | all of `src/packages/**`, fixtures, conformance, sync fs, `node-host.impure.ts` | rename to `@hancrafted/markdown`; `src/index.ts` + `command.ts` (the `--body/--frontmatter` adapter moves in from `cli`); eslint/prettier/depcruise rules ported to oxlint + fallow zones; conformance `runHostEntry` stops using `process.execPath` | eslint/prettier/depcruise configs, own `.archgate`, own lockfile |
| **init → init** (~75%) | `plan.ts`, `detect`, `facts`, json-merge, managed-block, line-endings, all 15 `integrations/**` (pure builders) | file classifier renames via `scripts/classify-files.ts`; `apply.ts` uses `Processes` and `Assets` (`copyAsset` = `assets.text` + write); `cli.ts` dissolves into `command.ts`; templates say `hancrafted verify` instead of `npx typescript-ai-harness`; self-install of the npm package removed | `bin/`, tsup config, `exec.ts` |
| **init → verify** (~70%) | `plans`, `change-kind`, `load`, `budget`, `preflight`, `config`, `types`, `mutation/invocation` | `scheduler` (`hold` + `sampleLoad` collapse into `cpu.lease`), `exec-step` (through `Processes`), `mutation/command` (fallow via `{repoBin:'fallow'}`) | `test-lock.ts` |
| **init → governor** | `lock.ts` stale/heartbeat/owner logic, idle sampling | generalised from one lock to N slots + FIFO tickets; pure `decide` extracted | per-repo `harness-locks/test.lock` |
| **init → adr / assets** | `manifest.ts`, `skills-lock.ts`, retire policy | `bundle.ts` reads through `Assets`, not `import.meta.url` | `assets/core-bundle/adrs` copy |
| **eval** (~60% of `evals/harness`) | every `*.pure.ts`, `ports.ts`, adapters, workspace, trace store, phoenix export, graders | `process.ts` is promoted to `host` as the `Processes` adapter; `promptfoo/provider.ts` and `judge-provider.ts` become `eval __provider` / `__judge` + shim; `cli.ts` → `command.ts` with `--repo`; agents lease one slot each | `skills/`, `tools/verify`, skill tests, SKL ADRs, depcruise/eslint/prettier |
| **cli** (U0, disposable) | `dispatch` idea | `Command` contract replaced (2.1); markdown adapter moves out | `command.types.ts` |

Order that keeps every step provable: kernel + host + cli contract (parity 12/12 still green) → root toolchain
and zones with planted reds → governor + verify → adr + assets → init → eval → dogfood.
