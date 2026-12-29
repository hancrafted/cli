---
title: Architecture sketch of the monorepo
description: 'The design that this repository was built from, with later changes and who accepted them in section 8. It is history: the ADRs and the code say what holds. Read it for a reason that no ADR gives.'
type: report
date: 2026-12-27
---

# hancrafted monorepo: architecture sketch

Status: **draft for the operator's review.** Nothing below is implemented yet. Synthesized from a three-way arena (base: candidate 1; grafts from candidates 2 and 3; see `docs/reports/architecture-arena/` and §8). Changes after acceptance are recorded in §8 with who accepted them.

Goal: one `hancrafted` binary (bun --compile, darwin-arm64) that absorbs markdown-harness, typescript-ai-harness and the skills eval harness, with the package graph, ports, ADRs and tooling fixed before more code moves.

Measured inputs (this checkout): markdown src 12.3k lines, 6.2k of them comment lines, 1 file imports a builtin. init src 4.7k lines, 22 files import builtins. eval harness (`packages/eval/evals/harness`, skills 95ee16e, `scripts/eval-measure.sh`) 38 source files, 1.9k lines, 13 files import builtins, 40 test files with 221 test cases after the U5b strip. 47 ADRs across three `.archgate/` folders at import; since U5b only the root folder holds ADRs.

## 1. Package graph

npm workspaces, `packages/<name>/`. A workspace package is the unit of dependency. A workspace package's `src` folder is one HMOD Package: `src/index.ts` and `src/contract.ts` are its entry points, and everything below is private and classified. markdown keeps its own layout, so its Packages are the `src/packages/<m>` folders (`packageGlob`, §8 U3b) and its entry is the root file of its `cli` Package (§8 U3f).

```
                         cli  (composition root, the only composer)
        ┌───────┬────────┬──┴─────┬────────┬─────────┐
        v       v        v        v        v         v
    markdown   adr <── init ──> verify    eval   host   slots   (slots: optional, only cli wires it)
        │       │        │        │         │      │      │
        └───────┴────────┴────────┴────┬────┴──────┴──────┘
                                        v
                                     kernel  (types only)
```

| package | single responsibility | runtime deps |
|---|---|---|
| `kernel` | Types only: Command contract, port interfaces, branded primitives. Changes only when a contract changes. | none |
| `host` | Node/Bun adapters that implement every kernel port. The only package that imports a Node builtin (except `node:path`). Also exports `memoryPorts()` for tests. | none |
| `slots` | Machine-wide CPU leases shared by every `hancrafted` process on the machine, across repos and worktrees. **Optional:** implements kernel's `SlotPool`; only `cli` imports it; off by default, switched on by one flag, and removable by deleting the package (§2, Slot pool isolation). | none |
| `markdown` | `markdown check|query|audit|assess`: governs a markdown corpus against its config. | marked, yaml |
| `adr` | The ADR pack product (`packages/adr/packs/`, versioned with the binary, embedded), `adr check` (drives the archgate binary), `adr sync [--check]`, `adr packs list`. | none |
| `init` | Plans and applies the harness into a target project (`Action[]` → executor), and brings a repo it made up to date (`hancrafted update`, a second command factory over the same planner, in `init/src/update/`; ARCH-006 to ARCH-012). | @clack/prompts |
| `verify` | Gate plans (lanes, change kind, preflight, budget) and mutation, executed under slot leases. | none |
| `eval` | promptfoo eval harness: `eval <skill>`, plus the hidden `eval provider|judge` that the provider shim calls. | @opentelemetry/* |
| `cli` | argv[0] dispatch, the COMMANDS table, the two entry files (`main.ts` for bun, `dev.ts` for node). | all of the above |

**Where the CPU scheduler lives.** `packages/slots`. Pool accounting is pure (`slots/src/pool/*.pure.ts`). The lease store is an impure shell over the kernel `Fs`/`Proc`/`Clock` ports, holding one file per lease under `<stateDirectory>/slots/` (`~/Library/Caches/hancrafted/slots`). It is machine-global by path, so worktrees and repos share it with no daemon. verify (step CPU) and eval (agent concurrency) consume it **only through kernel's `SlotPool` interface**, never by importing `slots`. It replaces init's per-repo `test.lock`. Eval needs no port lease, and the pool has no exclusive-resource kind (removed after U5d): each `eval` run picks its own free loopback port (`Machine.freeLoopbackPort()`), writes it into the run's copy of the promptfoo config and hands it to the agent CLIs as `OTEL_EXPORTER_OTLP_ENDPOINT`, so concurrent runs share nothing and the pool stays off by default (U5d). With the pool on, each agent and judge call of `eval provider|judge` holds one cpu slot (`underAgentSlot`); nested under a verify lease they draw on it like any nested call.

Allowed edges (the exhaustive list, everything else is red):

```
host    -> kernel
slots   -> kernel
markdown-> kernel
adr     -> kernel
verify  -> kernel
eval    -> kernel
init    -> kernel, adr/contract, verify/contract   # an installer depends on what it installs; adr/contract also carries the pack planner (U3c)
cli     -> kernel, host, slots, markdown, adr, init, verify, eval
tests   -> own package + host (memoryPorts via "@hancrafted/host/testing")
```

Each package has at most two public files: `src/index.ts` (the command factory, imported only by `cli`) and an optional `src/contract.ts` (types and constants another domain may import, fallow `allowTypeOnly`). `init` reads `adr/contract` (pack ids, `PackManifest`, the pack planner, `holdsPackSources`) and `verify/contract` (plan names, the `harness.config.json` schema) and never pulls in another domain's command.

Never: domain → host (a domain never sees Node), domain ↔ domain beyond `init → adr/contract | verify/contract`, anything → cli, kernel → anything. A verify step that needs another command runs it as a process (`[...proc.self, 'markdown', 'check']`), never as an import. That keeps one accounting path through slots.

## 2. Core types and signatures

```ts
// kernel/src/brand.types.ts
export type AbsolutePath = string & { readonly __brand: 'AbsolutePath' };
export type AssetId = string & { readonly __brand: 'AssetId' };     // repo-relative path of an embedded file
export type ExitCode = 0 | 1 | 2 | 3 | 130 | 143;                   // ok | failed gate | usage | environment | stopped by SIGINT | SIGTERM (128 + signal, as a shell reports a killed command)
export type EpochMilliseconds = number & { readonly __brand: 'EpochMilliseconds' };

// kernel/src/command.types.ts
export interface Io {
  out(text: string): void;               // streamed; long runs (verify, eval) print as they go
  err(text: string): void;
  readStdin(): Promise<string>;          // verify push reads pre-push refs
}
export type CommandName = 'markdown' | 'init' | 'update' | 'eval' | 'adr' | 'verify';
export interface Command {
  readonly name: CommandName;
  readonly summary: string;
  run(argv: readonly string[], io: Io, cwd: AbsolutePath): Promise<ExitCode>;
}
// Each domain exports a factory whose parameter is exactly the ports it needs (ISP). No command sees the whole bag.
//   export type VerifyPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine'> & { readonly slots: SlotPool };
//   export function createVerifyCommand(ports: VerifyPorts): Command;

// kernel/src/ports.types.ts. Owner: kernel. Implementer: host. Wired by: cli.
export interface Ports { fs: Fs; proc: Proc; clock: Clock; machine: Machine; assets: Assets; hash: Hash }

export type FsRead = { kind: 'text'; text: string } | { kind: 'missing' } | { kind: 'failed'; code: string };
export type EntryKind = 'file' | 'directory' | 'symlink' | 'other';
export interface Fs {                                   // synchronous, answers instead of throwing
  read(path: AbsolutePath): FsRead;                    // decodes UTF-8 lossily; a byte-exact read is readBytes
  readBytes(path: AbsolutePath): Uint8Array | undefined;   // update hashes installed skill folders byte for byte (U6c-5)
  readLink(path: AbsolutePath): string | undefined;    // a symlink's own target, undefined for a non-link (U6c-3, update reads link parts)
  list(directory: AbsolutePath): readonly { name: string; kind: EntryKind }[] | undefined;
  kindOf(path: AbsolutePath, follow: boolean): EntryKind | undefined;
  realpath(path: AbsolutePath): AbsolutePath | undefined;
  write(path: AbsolutePath, text: string, mode?: number): void;   // atomic: temp file + rename; mode for hooks (apply.ts:101,176); no mode keeps the replaced file's (U6c-5)
  makeDirectory(path: AbsolutePath, exclusive: boolean): 'made' | 'exists';   // exclusive = lock primitive
  makeTemporaryDirectory(prefix: string): AbsolutePath;            // eval workspaces, init render
  remove(path: AbsolutePath): void;
  rename(from: AbsolutePath, to: AbsolutePath): 'renamed' | 'exists' | 'missing';   // 'exists' when `to` exists at the check; a racing rename can still replace a file or an empty directory, never a non-empty one, so a mutex claim moves a non-empty folder and one claim wins each generation
  symlink(path: AbsolutePath, target: string): void;
  modifiedAt(path: AbsolutePath): EpochMilliseconds | undefined;
}

export type ProcessEnvironment = Readonly<Record<string, string>> & { readonly __brand: 'ProcessEnvironment' };
export interface ProcessRequest {
  command: string; args: readonly string[]; cwd: AbsolutePath;
  environment: ProcessEnvironment;                    // REQUIRED: nothing inherits process.env implicitly
  output: 'capture' | 'inherit' | 'tee';
  timeoutMilliseconds?: number;                       // SIGTERM to the group, SIGKILL after grace (eval's process.ts)
  input?: string;
}
export interface ProcessResult { code: number | null; stdout: string; stderr: string; timedOut: boolean; milliseconds: number }
export interface Proc {
  run(request: ProcessRequest): Promise<ProcessResult>;
  which(tool: string, cwd: AbsolutePath): AbsolutePath | undefined;   // <cwd>/node_modules/.bin first, then PATH
  readonly self: readonly string[];        // bun: [execPath]; node: [execPath, <repo>/packages/cli/src/dev.ts]
  readonly pid: number;
  isAlive(pid: number): boolean;
  startTime(pid: number): string | undefined; // ps lstart on POSIX, none on win32; tells a reused pid from its recorder
}
export interface Clock { now(): EpochMilliseconds; sleep(milliseconds: number): Promise<void> }
export interface Machine {
  readonly variables: Readonly<Record<string, string | undefined>>;   // snapshot, read-only
  baseEnvironment(): ProcessEnvironment;   // variables minus GIT_DIR/GIT_INDEX_FILE/... (git-env.ts, once)
  readonly home: AbsolutePath;
  readonly interactive: boolean;           // stdin and stdout are terminals (init asks only then)
  onInterrupt(handler: (signal: InterruptSignal) => void): () => void;   // 'SIGINT' | 'SIGTERM' while registered; returns the unsubscribe (init's rollback)
  readonly stateDirectory: AbsolutePath;   // ~/Library/Caches/hancrafted
  readonly cores: number;
  readonly platform: string;                // `process.platform`; the pool is off on 'win32'
  cpuTimes(): readonly { idle: number; busy: number }[];
  randomId(): string;                      // eval run ids (today randomUUID in cli.ts, cli-agent.ts)
}
export interface Hash { sha256(data: string | Uint8Array): string }   // lowercase hex of the UTF-8 bytes of a string or of the bytes; pure code takes it as an argument because HMOD-004 bars node:crypto. update's digest, the manifest and the skill folder hash read it
export interface Assets {                  // bun: /$bunfs via file imports; node: the repo tree
  text(id: AssetId): string;
  list(prefix: string): readonly AssetId[];
}
```

Composition root (`packages/cli`). The two entries differ only in the `assets` adapter.

```ts
// cli/src/compose.ts — the only file that names every domain factory and narrows the ports for each
export function compose(ports: Ports): readonly Command[] {
  const slots = slotsEnabled(ports.machine) ? slotPool(ports, limitsFor(ports.machine, profile)) : unboundedPool(ports.machine);
  return [
    createMarkdownCommand(pick(ports, 'fs', 'clock', 'machine')),
    createInitCommand(pick(ports, 'fs', 'proc', 'machine', 'assets', 'hash', 'clock')),
    createUpdateCommand(pick(ports, 'fs', 'proc', 'machine', 'assets', 'hash', 'clock')),
    createEvalCommand({ ...pick(ports, 'fs', 'proc', 'clock', 'machine', 'assets'), slots }),
    createAdrCommand(pick(ports, 'fs', 'proc', 'assets')),
    createVerifyCommand({ ...pick(ports, 'fs', 'proc', 'clock', 'machine'), slots }),
  ] satisfies readonly Command[];
}
// cli/src/dispatch.pure.ts
export function route(argv: readonly string[]): { command: Command; rest: readonly string[] } | { usage: string; code: ExitCode };
// cli/src/main.ts        (bun build --compile target)
import { EMBEDDED } from './embedded.generated.ts';     // one `import x from '...' with { type: 'file' }` per asset
process.exitCode = await dispatch(process.argv.slice(2), compose(nodePorts({ assets: embeddedAssets(EMBEDDED) })));
// cli/src/dev.ts         (node type stripping; hooks, tests, before the first build)
process.exitCode = await dispatch(process.argv.slice(2), compose(nodePorts({ assets: treeAssets(repoRoot) })));
// host/src/index.ts
export function nodePorts(overrides: Pick<Ports, 'assets'>): Ports;   // `satisfies Ports` inside
// host/src/testing.ts
export function memoryPorts(seed: MemorySeed): Ports & { written(): ReadonlyMap<string, string>; ran(): readonly ProcessRequest[] };
```

Domain package layout, shown for verify. The other domains follow the same shape.

```
packages/verify/
  package.json            { "name": "@hancrafted/verify", "exports": { ".": "./src/index.ts", "./contract": "./src/contract.ts" } }
  tsconfig.json           composite, references: kernel
  src/index.ts            export function createVerifyCommand(ports: VerifyPorts): Command   (entry, no classifier)
  src/contract.ts         plan names + harness.config.json schema types (read by init; types and constants only)
  src/plan/               plans.pure.ts (PLANS: one PlanSpec per plan name)  change-kind.pure.ts  preflight.pure.ts  plan.types.ts  *.test.ts
  src/budget/             budget.pure.ts  load.pure.ts (idle -> testTimeout only, no longer worker count)
  src/schedule/           gate-at.impure.ts (preflight, then the plan, at one root)  run-plan.impure.ts  (phases sequential, steps concurrent, each step under a Lease)
  src/facts/              git-facts.impure.ts  checkout-facts.impure.ts  config.impure.ts  (Pick<Ports,'fs'|'proc'>)
  src/mutation/           invocation.pure.ts  mutation.impure.ts  (fallow via proc.which, not process.execPath)
  src/lib/                json.pure.ts  error-text.pure.ts
```

Rule: `*.pure.ts` takes data and returns data. `*.impure.ts` takes a narrowed `Pick<Ports, ...>` and never imports a builtin. Only `src/index.ts` sees the package's whole `XPorts`. A port with one consumer is declared in that consumer (init's `Prompter`, eval's `Agent`, which the harness already declares in `evals/harness/ports.ts`); it moves to kernel only when a second package needs it.

```ts
// verify/src/schedule/run-plan.impure.ts
type SchedulePorts = Pick<Ports, 'proc' | 'clock' | 'machine'>;
export function runPlan(plan: Plan, pool: SlotPool, ports: SchedulePorts, io: Io): Promise<boolean>;
export function execStep(step: Step, lease: Lease, ports: SchedulePorts): Promise<StepRun>;  // no Lease, no exec

// kernel/src/slots.types.ts — the interface (two consumers: verify, eval). slots/src/index.ts implements it.
export interface SlotRequest { kind: 'cpu'; minimum: number; maximum: number; priority?: 'push' | 'commit' | 'other' }   // vitest: {2, cores-1}; oxlint/tsgo: {1, 4}
export interface LeaseOwner { readonly repo: AbsolutePath; readonly worktree: AbsolutePath; readonly label: string; readonly session?: string }
export interface Lease { readonly id: LeaseId; readonly cpu: number; readonly timeoutScale: number; release(): void }   // only acquire() makes one
export interface SlotPool {
  acquire(request: SlotRequest, owner: LeaseOwner, signal?: AbortSignal): Promise<Lease>;
  snapshot(): PoolSnapshot;                                     // `hancrafted verify --status`: who holds what, who waits
}
// slots/src/index.ts — the only export of the optional package
export function slotPool(ports: Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine'>, limits: PoolLimits): SlotPool; // { capacity, pushReserve }
// slots/src/pool/grant.pure.ts
export function decide(standing: Standing, conditions: Conditions): Grant[];   // every ticket it grants, in service order
//   tickets by class (push, commit, other), FIFO within a class; no cpu ticket passes a waiting cpu ticket
// slots/src/pool/reclaim.pure.ts
export function reclaimable(lease: LeaseRecord, alive: boolean, now: EpochMilliseconds): boolean;
//   pid dead, or heartbeat older than 60 s (init's lock.ts timings carry over)
```

Pool semantics.
- **Slot profiles.** A profile sets `cpuPercent`, `pushReserve`, `toolMaximum`, `testMinimum` and `testMaximum`. Two are built in. `shared` is for a machine a human also works on: 75, 2, 2, 3, 4. `agents` is for a machine only agents use: the same numbers with `cpuPercent` 100. The profile belongs to the user, not to a repository, because all repositories of a user share one pool: with a profile in each repository, the highest limit won. It lives in `config.json` in `Machine.configDirectory` (`$XDG_CONFIG_HOME/hancrafted`, or `~/.config/hancrafted`), not in the state directory, which is a cache folder that a cleaner may empty. `slotProfiles` there changes a built-in profile or adds one; a new one takes the fields it leaves out from `shared`. `HANCRAFTED_SLOT_PROFILE` wins over `slotProfile`; with neither, the profile is `shared`. A bad value or file is ignored and an unknown name means `shared`, so no run fails on a profile. `slot init` writes the choice. `slot` and `verify --status` print the profile, each ignored value and the path of the file.
- **Capacity** is `floor(cores × cpuPercent / 100)`, at least 1 and at most `cores - 1` (override `HANCRAFTED_CPU_SLOTS`). Under `CI=1` the pool is bypassed: every request gets its `maximum`.
- **Step sizes.** With the pool on, a tool step asks for 1 to `toolMaximum` slots and a test step for `testMinimum` to `testMaximum`, within `cores - 1`. With the pool off, a tool step asks for 1 to 4 and a test step for 2 to `cores - 1`.
- **Grant.** A request starts only if `min(maximum, free slots, floor(cores × idle))` reaches its `minimum`, so load from processes outside hancrafted still counts. Otherwise it **waits**, never taking a smaller lease. A request that starts gets `min(maximum, free slots)`. The idle reading covers the last seconds, so it includes the run's own tool steps that just ended. A lease never grows, so a size capped by that reading would stay small. The full size still counts against the idle cores left for the tickets behind it. `timeoutScale` keeps today's `load.ts` maths (`max(1/idle/1.5, 1)`, capped), read at every acquire in both pools, so a run that began on an idle machine still sees it get busy. A reading under 1 s old is reused, one between 1 and 5 s old is extended by the change since it, and an older one is replaced by a fresh 200 ms sample, so a long gap is never averaged into the number.
- **The push reserve** (U3h). A `commit` or `other` grant leaves `min(pushReserve, floor(capacity / 6))` slots free (2 of 12 on 16 cores with `shared`, none below 6 slots), and a `push` request may take them; a push also starts whatever the idle reading, like the valve below. One test step therefore never holds back a push, which waits only for leases of earlier pushes. The cost is up to 2 idle slots while no push runs, which the K=16 run measures.
- **The valve** (operator decision, kept after the U2c measurement). A cpu request that finds no cpu lease held starts even when outside load alone would make it wait. With no holder in the pool, waiting cannot free anything, so the wait would last as long as the outside load and no hancrafted process could end it. A gate that hangs on load it cannot relieve is worse than a gate that runs slower. The valve applies only to an empty pool: a second request still waits for the load ceiling.
- **Admission** is a short mutex around each read-decide-write (U3i). The mutex is a folder of numbered generations under `slots/mutex`, each holding its owner's pid, time and a unique token. An acquirer reads the highest generation; if it is released, its owner pid is dead, or the acquirer has itself slept 10 s while that generation stayed highest (the decision itself takes milliseconds; counting its own sleeps keeps a wall-clock step from freeing a live holder), the acquirer stages the next number under a private name and renames it into place. The rename fails once that number exists, so of all waiters that judged the same generation free, one wins. The winner then lists the folder again and holds the mutex only if no higher generation exists, because a slow acquirer can re-create a number a holder already swept; it gives such a number up. A holder releases by renaming its owner file to `released`, so the highest generation is never removed and no judgement can remove a live holder. The holder sweeps lower generations and staging older than 10 s, each first renamed to a private trash name so a slow writer never meets a half-removed folder. This replaced the U2f-B break lock: a waiter that judged the mutex stale took a second lock, judged again and renamed the mutex away, but the break lock itself had to be broken by age, and two waiters that both judged a crashed breaker's lock stale could both rename and enter. The U3i race test (12 real processes over a crashed holder, up to 40 ms before each rename; the break-lock runs also had a crashed breaker) overlapped in 9 of 10 runs under the break lock and in none of 60 under generations. What remains needs a stall past 10 s: a holder stalled that long is judged free and overlaps its successor. A clock step forward past 10 s can sweep a live claimer's staging folder; the claimer's write then fails with ENOENT, which counts as a lost claim, and it tries again.
- **One decision per admission** (U3h). The mutex holder decides the whole queue in service order and writes a lease for every ticket it grants, whichever process owns it; the owner picks the lease up at its next attempt. Before, each process decided only its own ticket from its own capacity and idle reading, so a waiter whose numbers said the head could start took what was left behind it while the head's process kept waiting. A request whose ticket the codec cannot read back throws at `acquire`.
- **Lost leases** (U3h). Heartbeats run under the mutex and refresh a lease only while its file exists. A holder whose lease another process reclaimed after a stall past 60 s keeps running (a slow gate beats a failed one) and re-queues its own request, capped at what it holds, with its first arrival time, minimum and class, so a re-queued push still waits only for earlier pushes; until that ticket is granted the work runs uncounted, but nothing behind the ticket is granted. Such a holder releases under the mutex, so a decider cannot grant its ticket after the release. A heartbeat or a re-queued release ignores any error it meets, coded or not, and leaves it to the next beat or to the 60 s reclaim (operator decision, U3i): a correct commit or push never fails on CPU coordination, so a defect there costs counting, never the run. A machine sleep past 60 s reclaims every live lease at once and the pool runs up to about twice its capacity until the old work ends (ARCH-005 Risk 6). Admission also sweeps crash leftovers: lower mutex generations and staging older than 10 s, and `.tmp` records older than 60 s.
- **Priority** (operator decision after U2c). A cpu request carries a class: `push` before `commit` before `other`, which is also the default. `verify` sets it from `Plan.name`, never the display label (a hook relabels its plan), so a `verify push` gets CPU before a `verify all` that queued earlier. Tickets are served by class and first in, first out within a class; ids of the same millisecond compare as numbers. In one phase `verify` asks for the test steps before the other steps, so short tool steps do not take the slots a long test step needs. There is no cpu backfill. A cpu ticket waits while any cpu ticket ahead of it waits, whatever its class, and each grant the queue would make counts against the idle cores left for the tickets behind it. The reason (U2f): with a reservation of free slots, a later ticket could only ever pass a cpu head that load blocked, because a head blocked by free slots leaves no slot to spare. Under a load block every grant spends the idle cores the head waits for, so a stream of backfills, from other agents in the same class or a lower one, kept the pool from emptying and the push waited without end. Without backfill the leases held when a ticket reaches the head only end, and the valve then starts it. A running lease is never pre-empted, so a push waits for a running lease to finish. Classes are strict, so a stream of pushes can keep `other` waiting; a push is a human act and ends.
- **Tickets** are one file per waiter, ordered by class and then by creation time. A ticket whose pid is dead is deleted by whoever next holds the mutex, so a crashed waiter never blocks the queue.
- **Nesting.** Each child gets `HANCRAFTED_LEASE=<id>:<cpu>`. A process that has this variable never touches the pool: its `acquire` returns `min(request.maximum, parent cpu)` at once. Siblings under one parent may together exceed the parent's grant; that over-subscription is bounded by the parent's own step concurrency and is measured in U2, not assumed away.

**Slot pool isolation** (operator decision after the U-1 spike was stopped; see `packages/slots/docs/reports/slot-premise-spike.md`).
- **One seam.** `SlotRequest`, `Lease`, `LeaseOwner`, `SlotPool` live in `kernel/src/slots.types.ts`. verify and eval depend on that interface only. `@hancrafted/slots` is imported by `cli/src/compose.ts` and nothing else (rule 21).
- **Off switch.** `slotsEnabled` returns off on `win32` first, even when `HANCRAFTED_SLOTS=on`; elsewhere `HANCRAFTED_SLOTS=on|off` wins, then `CI` set means off, then `harness.config.json` `slots` (`"on"`, `"off"`, `true` or `false`), and with none of them the pool is **off**. Off, `compose` wires `unboundedPool`: about 10 lines in `cli`, granting every request its `maximum` at once with `timeoutScale` from today's `load.ts` idle maths. That is today's behaviour minus the per-repo test lock. Default: **off**.
- **Default off** (operator decision after the U2c measurement, `packages/slots/docs/reports/slot-pool-measurement.md`). Once verify's `--testTimeout` override is fixed, the pool prevented no failure at K≤8 concurrent verifies and cost 14 to 25 % of the makespan; its one gain is responsiveness (p95 of `node -e 0` at 200 to 400 ms instead of 0.7 to 2.4 s). The package stays behind the flag, and the default is revisited after a K=16 run. `HANCRAFTED_SLOTS=on` or `slots` on in `harness.config.json` turns it on; `CI` still forces it off unless `HANCRAFTED_SLOTS=on`, and Windows always does.
- **Windows is off** (operator decision). The mutex generations and every record write rely on atomic renames, and a Windows rename can fail while another process holds a file inside open; no test has run the pool there, so a Windows gate could fail on the pool instead of on its own checks. The platform comes from `Machine.platform`, so the rule is tested on darwin. A Windows CI job that runs the pool tests lands before release (U7); until it is green the pool stays off there.
- **Types stay honest.** `execStep` still needs a `Lease`, so the type-level guarantee holds either way. Only who grants it changes.
- **Removal.** Delete `packages/slots`, its zone, ARCH-005 and one line in `compose`; nothing else references it. Rule 22 keeps both paths proven equivalent until then.
- **Measurement hook.** The on/off flag makes the pending U2 comparison (K concurrent verifies, pool on vs off) a one-variable experiment. vitest receives `--maxWorkers=<lease.cpu>`. Tools with a thread flag get it. A tool without one is counted at its `maximum`.

How each command plugs in:

| command | entry | ports used | notes |
|---|---|---|---|
| `markdown check|query|audit|assess [--body|--frontmatter]` | `markdown/src/packages/cli/index.ts` | none in U1 | Keeps its own declared gate (`src/packages/foundation/lib/platform/node-host.impure.ts`, HMOD-006 allows declared gates) and its `src/packages/<m>` paths, so the parity-proven package moves without an import rewrite. `parse-argv.pure` absorbs the `--body/--frontmatter` mapping (cli's `markdown.ts` is deleted). The pure `Termination` still exists; the entry writes it to `io` and returns its code, so byte parity holds. Moving it onto `Fs` is a later, optional unit. |
| `init [--yes] [--dry-run \| --check] [--integrations=<ids>] [--keep=<paths>]`, `init render <out>` | `init/src/index.ts` | fs, proc, machine, assets, clock | `plan(PlanInput{answers, facts, bundle, version}) → Action[]`. `apply` executes over ports and logs only the commands it runs; an interrupt (SIGINT, SIGTERM) during apply runs the same rollback as a failure (U3i), logs no command after it, and exits 130 or 143. Prompts stay in `init/src/prompt/ask.impure.ts` (clack). The archgate integration calls `adr`'s `packPlan`. |
| `update [--check] [--force[=<path>,...]] [--keep=<path>,...]` | `init/src/index.ts` (`createUpdateCommand`), code in `init/src/update/` | fs (read, readBytes, readLink, write, remove, symlink), proc, machine, assets, hash, clock | Re-plans the harness for the project's saved choices (`harness.config.json`: `adrPacks`, `integrations`, `oxlintRules`, `huskyHooks`) with the current binary, splits the plan into parts, decides each against `.hancrafted/manifest.json` (the table in ARCH-008), and applies all or nothing: files, then effects (pruning retired skill folders, npm install, the skills install, labels), then the manifest last, inside init's checkpoint and rollback (ARCH-012). A repo with no manifest takes its base from the git commit that first held `harness.config.json`. `--check` writes and runs nothing and takes any tree; a write run needs a clean tree. It is a second factory in `init`, not a package, because it reuses init's planner, registry and executors, and a package would need an `update -> init` edge the graph forbids. It reaches `adr` and `verify` only through the `init` edges above, and is not wired into `verify`: an adopter's gate must not fail because a newer binary exists on one laptop. |
| `eval <skill> [--ref] [--regrade] [--repo <dir>] [-- promptfoo args]`, `eval export <skill> [run]`, hidden `eval provider|judge` | `eval/src/index.ts` | fs, proc, clock, machine, assets (slots in U5d) | `--repo` names a folder laid out like the skills repo (`evals/skills/<skill>`, `skills/<skill>`), default the current folder, so the repo root is never found by `git rev-parse --show-toplevel`; the skill is installed by `git -C <repo> archive <ref> skills/<skill>`. Writes the embedded `provider.mjs`, `judge.mjs`, `exchange.mjs` and a `run.json` (repo, skill folder, ref, run id, regrade source, `proc.self`) into the run folder, and a copy of the suite's promptfooconfig with its `file://.../harness/promptfoo/provider.ts` and `judge-provider.ts` ids rewritten to the shims (the copy sits beside the original so relative `file://` paths hold, and is removed after the run). Each shim call spawns `[...self, 'eval', 'provider']` (or `judge`), sends the call as JSON on stdin and reads the answer from stdout; the shim numbers the repeats of one case so a re-grade hands each its stored row. Environment and settings (`EVALS_LIVE`, `EVALS_CLAUDE_BIN`, `EVALS_COPILOT_BIN`) are read only in `cli/src/lib/eval-settings.pure.ts`. promptfoo's exit code maps to 0 or 1. |
| `adr check [--base <ref>]`, `adr packs list|sync` | `adr/src/index.ts` | fs, proc, assets | `check` spawns `archgate check` (tool from PATH or `.bin`) over every file, or over the files changed since `--base <ref>`. `sync` writes packs and applies the retire policy. |
| `slot`, `slot init [--profile=<name>] [--check \| --dry-run]` | `slots/src/index.ts` (`createSlotCommand`) | fs, machine | `slot` prints the lines of `verify --status`; `cli` builds them once and hands them to both commands. `slot init` sets `slotProfile` in the user's `config.json` and nothing else. It lives in `slots`, so removing the pool removes the command. The question is `init`'s `askChoice`, injected by `cli`, because only the prompt folder of `init` may import clack. |
| `verify [quick|commit|all|push|static|unit|nightly|build|mutation] [--gate] [--dry-run] [--skippable] [--status] [--from-hook]` | `verify/src/index.ts` | fs, proc, clock, machine, hash + slots | A bare `verify` runs `all`; generated callers write the plan name. Plans read `harness.config.json` and `package.json` in `cwd`. Works on any repo, this one included. A passing `verify push` writes a pass stamp (commit plus a fingerprint of `harness.config.json`, `package.json` and the lockfile) under the git folder, and writes none when a lockfile on disk differs from the commit's (U3i); `verify push --from-hook` reads the pre-push refs from stdin and exits 0 at once when the stamp covers every pushed commit, so a long hook does not idle the connection git already opened. A manual `verify push` always runs in full. Hook mode (`verify commit --from-hook` from pre-commit, `verify push --from-hook` from pre-push) never runs a plan in the checkout: pre-push peels each pushed object to a commit and verifies every distinct commit in its own temporary detached worktree under `<stateDirectory>/verify-worktrees`, and pre-commit writes the hook's index as a tree and verifies it in a worktree at HEAD (lint-staged alone runs in the checkout first, since its fixes belong in the commit). Plan, config and change set come from git objects. Started in a folder below the git root (husky's subfolder pattern, U6y), hook mode reads the folder's `harness.config.json` and changes (`git show <tree>:./harness.config.json`, `diff --relative`), runs the steps in the same folder of the worktree, and resolves a relative `core.hooksPath` from the git root. A snapshot whose lockfile differs from the checkout's fails closed with what to run. node_modules is linked entry by entry, workspace links and bins point into the worktree (a bin the checkout has and the worktree lacks fails the plan instead of skipping its step), and each worktree carries an owner record (pid, start time) so a later run sweeps the ones whose owner is gone. Manual runs test the working tree. A phase that holds a step with `outputs` runs under a build lock keyed by the folder its steps run in (`<stateDirectory>/verify-locks/<first 32 hex characters of the sha256 of the real path>/`, numbered generations with a holder record of pid and start time, taken over when that process is gone), so two runs in one checkout never run their build phases at once; a second run waits, says who holds it and says so again every five minutes. The lock fails open: a system error while taking, sweeping or releasing it prints a warning and the phase runs without it, while an error without a system code (a bug in the lock) still fails the run (U6u). |

## 3. DIP, cohesion and SOLID, concretely

- **DIP.** Domains import only `kernel` interfaces. `host` implements them. `cli` is the one place that names both. The 22 builtin-importing files in init and 13 in eval become port calls.
- **SRP / cohesion.** Each package changes for one reason (table above). mutation stays inside verify because it shares lanes, config and change kind with the other gates. slots is separate because two packages consume it (verify, eval), and because it is the one component kept optional until measured. The pack catalog sits in `adr`, apart from `init`, because three readers use it: init (install), `adr packs sync` (upgrade) and this repo (dogfood).
- **OCP.** A new command is a new package plus one line in `COMMANDS`. A new integration is a folder plus a registry line (already true in init). A new gate step is `extraVerifySteps` in config, with no code change.
- **LSP.** `nodePorts` and `memoryPorts` run one shared contract suite (`host/src/ports.contract.test.ts`, parameterised over both). Domain tests on `memoryPorts` are only worth something because that suite passes.
- **ISP.** Each shell takes `Pick<Ports, ...>`, never the full record. `Fs` is narrow, synchronous and never throws, which is markdown's `node-host` discipline adopted for the whole repo.
- **Types do the work.** `ProcessRequest.environment` is required and branded, so GIT_* leakage can't be expressed ("test-inherits-git-env-corrupts-host-repo"). `execStep` needs a `Lease`, so running a step outside the pool won't compile.

Abstractions I deliberately did not add:
- **No Git port.** Four domains use disjoint git subcommands. Each owns one `*-git.impure.ts` over `proc` plus a pure parser. A shared Git interface would be a fat union.
- **No Prompt/TTY port.** clack is used only in init's prompt shell. The `--yes` path is the tested seam, and a port for a single interactive caller is ceremony.
- **No async Fs.** Every current caller is synchronous, markdown's parity depends on it, and a single-threaded CLI gains nothing.
- **No shared argv framework.** The grammars differ: markdown has positional Modules, eval passes arguments through to promptfoo. Each domain owns a pure parser, and cli splits only the first token.
- **No DI container, plugin loading, or dynamic command discovery.** It is one static binary, so a static table is enough.
- **No Logger port.** `io.out`/`io.err` are enough.
- **No routing of `node:path` through host.** posix `join/relative/dirname/basename/normalize` are pure and allowed everywhere. `path.resolve` and `process.cwd` are banned outside host because they read ambient state. This deletes markdown's six path wrappers.
- **No harness-config package.** verify owns the `harness.config.json` schema. init writes defaults through its `init → verify` edge. archgate rules parse the file themselves because they can't import.

## 4. Enforcement: rule → mechanism → planted violation that must go red

| # | rule | check | planted one-liner |
|---|---|---|---|
| 1 | Only `host` and markdown's declared gate import builtins (except `node:path`) | oxlint `no-restricted-imports` (patterns `node:*`, `fs`, `child_process`, `os`, ...), override off for `packages/host/**` and `packages/markdown/src/packages/foundation/lib/platform/**` | `import { readFileSync } from 'node:fs';` in `packages/markdown/src/foundation/load-config.ts` |
| 2 | No `process`/`console` globals outside `host` and `cli/src/{main,dev}.ts` | oxlint `no-restricted-globals` + override | `process.exitCode = 1;` in `packages/verify/src/index.ts` |
| 3 | Package edges = the list in §1 | root fallow zones (one per `packages/<p>/**`, `allow` = edge list), fallow `unlisted-dependencies` per workspace, archgate `ARCH-003` rule diffing every `packages/*/package.json` deps against the edge table | `import { verify } from '@hancrafted/verify';` in `packages/markdown/src/cli/run.impure.ts` |
| 4 | No deep import into another package | `exports: {".": ...}` only (tsgo nodenext resolution errors) + fallow `publicFiles` | `import { planFor } from '@hancrafted/verify/src/plan/plans.pure.ts';` |
| 5 | Module (HMOD Package) directions inside a package | fallow zones generated from root `harness.config.json` `zoneGlobs` by `scripts/gen-fallowrc.ts` (U3d; init's template renders the targets' `src/packages/<p>` layout, not this one), drift-checked by the `gen-fallowrc` step of `verify commit`, `static`, `all` and `push` | `import { frontmatterModule } from '../frontmatter/module.ts';` inside `packages/markdown/src/body-structure/` |
| 6 | kernel is types only | archgate `ARCH-002` `kernel-types-only` (every kernel file is `.types.ts` or `index.ts` and erases to an empty program) + `HMOD-003` (types file holds no runtime value) + fallow zone glob `packages/kernel/src/**/*.types.ts` only | `export const DEFAULT_CAPACITY = 7;` in `kernel/src/ports.types.ts` |
| 7 | No cycles | fallow `circular-dependencies: error` | `import type { Lease } from '@hancrafted/slots';` in `packages/kernel/src/ports.types.ts` |
| 8 | `.pure` files are pure | archgate `HMOD-004` + fallow `boundaries.calls.forbidden` (`Date.now`, `Math.random`, `process.*`) per zone, oxlint `no-restricted-globals` as fallback | `const at = Date.now();` in `verify/src/plan/plans.pure.ts` |
| 9 | Host adapters match kernel ports | `export const nodePorts = {...} satisfies Ports` (tsgo) + the shared contract suite run on node and memory | rename `Fs.read` to `Fs.readText` in host only |
| 10 | Spawns carry an explicit environment | `environment` required and branded in `ProcessRequest` (tsgo) | `ports.proc.run({ command: 'git', args, cwd, output: 'capture' })` |
| 11 | No CPU-heavy step outside a lease | `execStep(step, lease, ...)` signature (tsgo) + slow test: K=6 concurrent `verify unit` in 3 temp repos, sampled peak `Σ lease.cpu ≤ capacity` | change `decide` to `<= capacity + 1` → slow test red |
| 12 | Assets only through the generated manifest. No `import.meta.url` / self-relative reads | archgate `ARCH-004` rule (grep `import.meta.url|import.meta.dirname|import.meta.filename` in workspace packages and `scripts/`, except `packages/host`, test files and the pack assets) + `npm run gen:embedded:check` in `verify static`, `all` and `push` | add `packages/adr/packs/HCODE-007-x.md` without regenerating → `--check` red |
| 13 | Binary behaves like source | `verify build`: `bun build --compile` then `scripts/parity-markdown.ts` (12/12) + `dist/hancrafted init --yes` render-report diff + `dist/hancrafted adr check` | point parity at `/usr/bin/true` → 12 differ |
| 14 | Size/complexity caps (7 / 30 lines / 3 params / depth 3 / 250 lines) | root `.oxlintrc.json` | a 31-line function in `eval/src/report/report.pure.ts` |
| 15 | Unused exports/files/deps across workspaces | knip `workspaces` map + fallow `unused-files: error` | `export function unusedHelper() {}` in `adr/src/catalog/pack.pure.ts` |
| 16 | eval's `*.pure.ts` do no I/O; the eval-local `Agent` port stays, so its core, edge and skill boundaries are fallow zones (`eval:core`, `eval:edge`, `eval:skills:*`) and oxlint keeps the agent packages out of core | covered by rule 1 (builtins only in host) + rule 8 (purity) | `import { readFileSync } from 'node:fs';` in `eval/src/report/report.pure.ts` |
| 17 | Every command is registered and every registered name has a package | `COMMANDS ... satisfies readonly Command[]` + `CommandName` union + test asserting `COMMANDS.map(name)` equals the union | add `'doctor'` to `CommandName` only |
| 18 | ADR shape, symlinks, suppressions, comments, naming, test shape | existing archgate `.rules.ts` (HADR/HCODE/HTEST) at root | `// oxlint-disable-next-line` anywhere in `packages/**` |

| 19 | Every source file is in a zone | fallow `coverage.requireAllFiles` | add `packages/verify/src/util.ts` matching no zone glob |
| 20 | The binary reads no asset from the source tree | `scripts/binary-smoke.ts` in `verify all`, `push` and `build`: copy the compiled binary into an empty temp dir, run `adr packs list`, `adr sync` and `adr sync --check` there and compare every written byte with the tree. `init --yes` runs there too, with recording `npm`, `npx`, `gh` and `node` on the path, and its tree and commands are compared with the source's | delete one entry from the generated asset table |

| 21 | Only `cli` imports `@hancrafted/slots` | fallow zones: `slots` is in no zone's `allow` list except `cli`'s | `import { slotPool } from '@hancrafted/slots';` in `packages/verify/src/schedule/run-plan.impure.ts` |
| 22 | verify and eval behave the same with the pool off | vitest: one plan run under `unboundedPool` and under a real `slotPool` with capacity ≥ demand, identical step results | make `unboundedPool` grant `minimum` instead of `maximum` |
| 23 | Synced ADR copies equal the pack | `hancrafted adr sync --check` in `verify static`, `all` and `push` (lane docs, so a docs-only hand edit is caught) | hand-edit one line of `.archgate/adrs/HCODE-003-comments.md` |

| 24 | Every `adrExemptions` glob names the unit that removes it, and the unit is still open | HCODE-006 rule `exemption-names-removing-unit`: `adrExemptionUnits` in `harness.config.json` against the unit lines of `.audit/hancrafted-monorepo.todo.md` | add `"adrExemptions": { "HMOD-001": ["packages/markdown/src/*.ts"] }` with no `adrExemptionUnits` entry |
| 25 | `.fallowrc.json` equals the zones generated from `zoneGlobs` | `node scripts/gen-fallowrc.ts --check` as the `gen-fallowrc` step of `verify commit`, `static`, `all` and `push` | widen one `allow` list in `.fallowrc.json` by hand |
| 26 | HCODE-006 is never shipped in a pack | the shipped-packs tests (no pack ships it and `packs.json` `history` does not list it, so `adr sync` neither writes nor retires it; U3g), `parity:init` | list `HCODE-006` in the core pack |

Each planted line goes in a throwaway commit during U1 and must turn its check red before the rule counts as enforced (the parity check proved this pattern in U0).

## 5. ADR set (47 → 31: 23 synced pack ADRs + 8 repo-only): packs are a product, this repo syncs them

Direction **reversed in U-1** (subtraction audit). Source of truth for shipped ADRs: `packages/adr/packs/` (the ADR `.md` + `.rules.ts` files and `packs.json`, today `harness-bundle.json`), versioned with the binary and embedded in it. This repo installs them with `hancrafted adr sync` exactly as any target does; the synced copies under root `.archgate/adrs/` are committed and `adr sync --check` (rule 23) fails any hand edit. Repo-only ADRs live only in root `.archgate/adrs/` and are never packed. Deleted: `packages/init/scripts/capture.ts`, `scripts/self-apply.ts`, `packages/init/assets/core-bundle/`, the CI bundle-freshness job, and the three package `.archgate/` folders. Domains in `config.json`: HADR, HCODE, HDEP, HMOD, HTEST (synced; HCODE-006 is the one repo-only HCODE), ARCH, MD (repo-only).

Shipped pack (23; synced here and installed into targets; HCODE-006 is repo-only per decision A). Rule-mechanism candidates from the audit, decided when `adr` is built: HADR-002's frontmatter checks duplicate markdown-harness's archgate-adr rule; HMOD-004's purity checks move to fallow `calls.forbidden`; HMOD-001 overlaps fallow `requireAllFiles`.

| id | title | fate | absorbs |
|---|---|---|---|
| HADR-001 | ADR content | keep | md GEN-001, eval GEN-001 (content, size budget) |
| HADR-002 | ADR layout and frontmatter | keep | md/eval GEN-001 (frontmatter) |
| HADR-003 | ADR body shape | keep | md/eval GEN-001 (sections) |
| HADR-004 | ADR rules files | keep | md GEN-001 (companion duties) |
| HADR-005 | ADR symlink into .claude/rules | keep | md GEN-002, eval GEN-002 |
| HADR-006 | ADR rule markers | new in U3i: split from HADR-003 to fit the 250-line cap | md/eval GEN-001 (rule mentions) |
| HCODE-001 | Lint and format toolchain | keep | |
| HCODE-002 | No suppression directives | keep | md GEN-003 (suppression clause) |
| HCODE-003 | Comments | keep | eval GEN-006 |
| HCODE-004 | Pointer markers | rewrite: register `debt:` marker | |
| HCODE-005 | Naming | keep | eval GEN-007 |
| HDEP-001 | Dependency admission bar | keep | md ARCH-001, eval ARCH-001 (review half) |
| HDEP-002 | Version ranges | keep | md/eval ARCH-001 (mechanical half) |
| HDEP-003 | Dependency graph base | keep | |
| HMOD-001 | Source layout | rewrite: `packageGlob` project value (default `src/packages/*`, here `packages/*/src/*`). `files: ['**/src/**', ...]` | md ARCH-004 (tree) |
| HMOD-002 | File classifiers and names | rewrite: globs only | md ARCH-004 (classifier, naming) |
| HMOD-003 | The types classifier | keep | md ARCH-005 |
| HMOD-004 | The pure classifier | rewrite: Math/Date boundary from md, `node:path` admitted, `path.resolve` banned | md ARCH-006 |
| HMOD-005 | The impure classifier | keep (+ "a shell takes its ports as arguments") | md ARCH-007 |
| HMOD-006 | Package boundaries | rewrite: gate declared as `gate: true` in `zoneGlobs` | md ARCH-008 (generic half) |
| HTEST-001 | Test determinism | keep | md ARCH-003, eval ARCH-003 (behavioural don'ts) |
| HTEST-002 | Test shape | keep | md/eval ARCH-003 (three blocks, AAA) |
| HTEST-003 | Test lanes | rewrite: lanes run under slot leases. The 3 s budget is measured inside a lease | |

Repo-only (8):

| id | title | scope (`files:`) | from |
|---|---|---|---|
| ARCH-001 | One binary, one Command contract, one composition root | `packages/*/src/index.ts`, `packages/cli/**` | new |
| ARCH-002 | Ports live in kernel, adapters in host | `packages/**` | new |
| ARCH-003 | Workspace package graph and allowed edges | `packages/*/package.json`, `.fallowrc.json` | new |
| ARCH-004 | Embedded assets through the generated manifest | `packages/**`, `scripts/gen-embedded.ts` | new |
| ARCH-005 | The machine-wide slot pool | `packages/slots/**`, `packages/verify/**`, `packages/eval/**` | new (replaces test.lock) |
| ARCH-006 | Dogfood: hooks and CI run hancrafted | `.husky/**`, `.github/**`, `package.json` | new |
| MD-001 | Conformance fixtures and the data-driven runner (~40 lines) | `packages/markdown/fixtures/**`, `packages/markdown/src/**/conformance*.test.ts` | md ARCH-002, 009, 010, 011 |
| HCODE-006 | Escalated tech debt (repo-only, decision A) | `harness.config.json`, `.audit/hancrafted-monorepo.todo.md` | eval GEN-004, rewritten so `debt:` points to an in-repo record, not an external URL (HCODE-004 forbids URLs); its one rule keys every `adrExemptions` entry to an open unit (U3d) |

Fate of all 47:
- **markdown (15).** ARCH-001→HDEP-001/002. ARCH-002→MD-001. ARCH-003→HTEST-001/002 ("two import homes" dropped, HMOD-002 covers it). ARCH-004→HMOD-001/002. ARCH-005→HMOD-003. ARCH-006→HMOD-004. ARCH-007→HMOD-005. ARCH-008→HMOD-006 + fallow zones (Modules never import each other). ARCH-009→MD-001. ARCH-010→MD-001. ARCH-011→MD-001. ARCH-012→fallow zones (contract packages import no Module). GEN-001→HADR-001..004 and HADR-006 (split from HADR-003 in U3i). GEN-002→HADR-005. GEN-003→HCODE-002 (the "what belongs" clause is dropped because fallow `unused-files` and knip hold it mechanically).
- **eval (10, decided in U5b, one row each in the audit log; the folder is deleted).** ARCH-001→HDEP-001/002. ARCH-003→HTEST-001/002/003 (browser-grader clause dropped, it is skill content). GEN-001→HADR-001..004 and HADR-006 (split from HADR-003 in U3i). GEN-002→HADR-005. GEN-004→HCODE-006. GEN-006→HCODE-003. GEN-007→HCODE-005. SKL-001, SKL-002 and SKL-003 are dropped here and move to hancrafted/skills, the repo that owns skill content. Four rules the harness or its suites depend on have no pack home yet, and U5c settles them when the harness enters the gate: the grader-folder test shape (one `describe` named for the grader around the three blocks, rejected by HTEST-002), the `*.live.test.ts` lane (HTEST-003 admits only `.slow` and `.build`), the `// SETUP`, `// CHECK`, `// VERDICT` grader markers (not in the HCODE-003 registry), and the `tech-debt:` URL in `adapters/claude.ts` (HCODE-004 forbids URLs, HCODE-006 wants a repo record).
- **init (22).** All kept as the pack. HCODE-004, HMOD-001, HMOD-002, HMOD-004, HMOD-006 and HTEST-003 are rewritten as listed.

Package-scoped by glob: MD-001 (markdown), ARCH-005 (slots, verify, eval). HMOD-* are repo-wide by glob but narrowed by `harness.config.json` `sourceGlobs: ["packages/*/src/**/*.ts", "scripts/**/*.ts"]`. No comment exemption: markdown's 6.2k comment lines go through a codemod in U1 (decision B, resolved by the audit). EVAL-001 is gone: the eval `Agent` port it governed stays eval-local (U5a), and its boundaries are fallow zones since U5c1.

## 6. Root tooling layout

Root (one of each):
```
package.json            workspaces packages/*, every devDependency (tsgo, oxlint, oxfmt, fallow, knip, vitest, archgate, husky, bun), no gate scripts
package-lock.json  .npmrc (save-prefix=~)  .nvmrc
tsconfig.base.json      strict, nodenext, allowImportingTsExtensions, noEmit, erasableSyntaxOnly
tsconfig.json           solution file: references every packages/*/tsconfig.json (tsgo -b, incremental per package)
.oxlintrc.json          one config, overrides by glob (host gate, pure files, tests, cli entries)
.oxfmtrc.json
.fallowrc.json          GENERATED from harness.config.json zoneGlobs by scripts/gen-fallowrc.ts, drift-checked
knip.json               workspaces map, entry = packages/*/src/index.ts + cli/src/{main,dev}.ts
vitest.config.ts        test.projects = packages/*; vitest.slow.config.ts, vitest.build.config.ts, vitest.mutation.config.ts
harness.config.json     baseBranch, sourceGlobs, packageGlob, zoneGlobs (with gate), extraVerifySteps, mutation, slots (on|off)
markdown-harness.config.yaml   docs corpus (dogfooded by `hancrafted markdown check`)
.archgate/              config.json, rules.d.ts, adrs/ (synced pack copies + repo-only ADRs; packs.json lives in packages/adr/packs)
.claude/rules/          symlinks (HADR-005)
.husky/                 pre-commit: node packages/cli/src/main.ts verify commit --from-hook;  pre-push: ... verify push --from-hook
.github/workflows/      ci.yml (build binary, then dist/hancrafted verify all + verify build), nightly.yml, release.yml, security.yml
scripts/                gen-embedded.ts, parity-markdown.ts, parity-init.ts, parity-adr.ts
AGENTS.md  CLAUDE.md -> AGENTS.md
```
Per package (only): `package.json` (name, `exports`, runtime `dependencies`, no scripts, no devDependencies), `tsconfig.json` (extends base, `composite`, references = its allowed edges), `src/`, and markdown's `fixtures/`.

Deleted per package: `.archgate/ .husky/ .github/ .claude/ eslint.config.mjs .dependency-cruiser.cjs .prettier* .lintstagedrc.json knip.json vitest*.config.* tsup.config.ts package-lock.json skills/ skills-lock.json bin/`. Agent docs merge into the root `AGENTS.md`. U5b deleted eval's `docs/`, `tests/`, `tools/` and every skill but `skills/refine`; they stay in hancrafted/skills. The `refine` copy left once the skill and its suite moved to the root `skills/refine` and `evals/skills/refine`. `evals/harness/smoke` and `skills/hancrafted-setup` (the skill the harness installs into each run by `git archive`) are the inputs of the U5 gate.

## 7. Migration fit

Survival percentages are estimates from reading the code. Line counts are measured.

- **markdown (12.3k src lines). About 95% of files survive as-is in U1** (it keeps its gate and `src/packages/` paths; the cross-judge corrected the original 90% claim, which also flattened paths). Every `*.pure.ts`/`*.types.ts` under frontmatter, body-structure, response-contract, config-contract and conformance moves unchanged. Reshaped in U1: a `src/index.ts` exporting `createMarkdownCommand`, the `--body/--frontmatter` mapping in `parse-argv.pure.ts`, `cli/cli.ts` deleted (entry moves to `packages/cli`), conformance's `runHostEntry` stops spawning `process.execPath`. Later and optional: delete `node-host.impure.ts`, move the ~6 impure read/tree files onto `Pick<Ports,'fs'|'clock'|'machine'>`, flatten `src/packages/<m>` to `src/<m>`, collapse path wrappers to `node:path`. Unknown and measured first in U1: the count of oxlint cap violations (30 lines, complexity 7). markdown was linted by eslint with different caps. **Cut in U1 (audit):** the conformance runner code shrinks to one data-driven vitest file (~150 lines; fixtures kept); `runHostEntry`/`run-entry.ts`, `cli/assessment.ts`, `node-support.pure.ts` and ~11 one-line re-export files go; a comment codemod strips name-restating JSDoc and depcruise-citing headers, and the invariants in the rest move into tests or types; `docs/research`, three `docs/agents` files and 6 of 12 design records go to git history; skill scripts: `assess-hook.mjs` becomes `hancrafted markdown assess --hook`, the other three are cut, skill text moves to hancrafted/skills.
- **init (4.7k src lines). About 60% survives.** The 15 `integrations/*` plan builders, `plan.ts`, the `Action` union, `preset`, `json-merge`, `managed-block` and the manifest/retire logic move unchanged. Reshaped: `apply.ts` runs over `fs`/`proc`. `exec.ts`, `git.ts` and `git-env.ts` are deleted (host `Proc` + `baseEnvironment`). `bundle.ts` and `skills-lock.ts` move to the `assets` port, and the bundle reader moves to `adr`. `cli.ts` is split into `src/index.ts` (argv) and `src/prompt/ask.impure.ts` (clack). `verify/` and `mutation/` move to `packages/verify`. There, plans, change-kind, budget, preflight and config survive. The scheduler survives with `Hold` replaced by leases. `lock.ts`/`test-lock.ts` are rewritten as `slots` (N weighted slots, FIFO tickets, stale reclaim kept). `exec-step`, `git-facts` and `checkout-facts` are re-shelled on ports. `load.ts` keeps idle sampling only for `testTimeout`. mutation spawns `proc.which('fallow')`, which fixes the `process.execPath` break. `assets/core-bundle/`, `scripts/capture.ts` and `scripts/self-apply.ts` are deleted (packs move to `packages/adr/packs`). **Cut (audit):** the npm self-install of the harness package (a binary version pin in `harness.config.json` replaces it); apply-time skill scripts (`drive setup`, `setup-husky`) become planned `Action`s so `render` reports them; The per-repo `test.lock` is deleted; with slots off, verify runs unbounded as described in §2.
- **eval (1.9k harness lines of a 1,115-file import, re-synced to skills 95ee16e in U5a). About 60% of the harness survives. U5b deleted 792 of the 1,115 imported files (71%); the 323 left are listed in `scripts/eval-strip/keep.txt` and checked by `node scripts/eval-strip/eval-strip.mjs check`.** Survive as-is: `report`, `spans`, `cli-args`, `judge-config` (was `judge-args`), `agent-choice` (no longer `.pure`: it imports the adapter specs), `replay`, `export-args`, `loopback`, `claude-stream`, `metadata`, `guards`. Skills already made two of the audit's moves: `TraceStore` and `file-trace-store` are gone, and `process.env` and the Claude settings are read only at the three promptfoo entry points (`promptfoo/cli.ts`, `provider.ts`, `judge-provider.ts`) plus the vitest setup `strip-git-env.setup.ts`. New since the U0 import: `results-folder` (one module for the results folder and the latest run; it still writes `traces.json`), `results-reader` (reads `promptfoo.json` once into harness rows), `launcher` (one spawner shared by the CLI adapters), `proof.ts`, and the grader contract `graders/grader.types.ts` + `graders/verdict.pure.ts` with one folder per grader. **Cut (audit):** `traces.json` (Phoenix export reads `promptfoo.json` via `spansFromOutput`), the `Agent` port and `fake` adapter (`EVALS_CLAUDE_BIN` + `fake-cli.sh` fixture), all of `tools/`. The `Agent` port still exists in `evals/harness/ports.ts`, and the U5c todo line keeps it eval-local, which contradicts this cut; U5c decides. `proof.pure.ts` and the `ends-with-line-containing` grader (was `last-line-contains`) move to hancrafted/skills. Graders get one types-only kit file (`GraderContext`, `RunMetadata`, `ToolCall`). Reshaped in U5c2: `promptfoo/cli.ts` is `promptfoo/run.ts` over ports, and `provider.ts`/`judge-provider.ts` are `provider-call.ts`/`judge-call.ts` behind the embedded `.mjs` shims; `fake-cli.sh` is an asset passed to `bash -c`, so the binary needs no file on disk. The kernel gained `ProcessRequest.timeoutMilliseconds`/`killGraceMilliseconds`, `ProcessResult.timedOut`, `Proc.self`, `Machine.randomId()` and `Machine.baseEnvironment(extra, omit)`, and in U5d `Machine.freeLoopbackPort()`. Zones: `eval` (src), `eval:test` (harness, skill and script tests) and `eval:src:test` (src tests, the only test zone that may import `eval`), the two zones that allow host, `eval:core` and `eval:edge` (both allow kernel), `eval:assets`. `process.ts` group-kill moves into host `Proc`. `workspace.ts` (git archive) and phoenix `export` are re-shelled on ports. No per-run kit materialization: the types-only kit needs none (unverified that promptfoo's loader drops `import type`; spike before eval). `evals:view` becomes `hancrafted eval view` (parity gap found by the audit). The to-review runner stays in hancrafted/skills. U5b also deleted `boundaries.slow.test.ts` and `graders/verdict-assertion.slow.test.ts`, which ran skills' depcruise and eslint configs; U5c re-expresses their rules (the harness never imports a suite, core never imports an adapter, no suite imports another, a `Verdict` comes only from `verdict()` or `notGraded()`) as fallow zones and an oxlint rule.

Order (fits the existing U1..U7): U1 root toolchain + kernel/host + markdown (own gate, audit cuts, comment codemod; parity 12/12 stays green). U2 verify with `unboundedPool`, then slots behind the flag, then the pool-on/off measurement. U3 adr + init (render-report parity). U4 eval. U5 dogfood hooks/CI. Each unit ends in its planted-red checks from §4.

## 8. Arena synthesis and open items

Base: candidate 1 (Opus). Cross-judge (Fable, other family than the parent) scored C1 24/30, C2 22, C3 16 and agreed on the base. My own criterion-by-criterion read agreed. Inputs and verdict: `docs/reports/architecture-arena/`.

Grafts:
- From C2: narrow `createXCommand(ports: XPorts)` factories instead of one `CommandContext` bag; markdown keeps its declared gate and paths in U1; load-aware grant `floor(cores × idle)` with below-minimum = wait; `CI=1` bypass; the rule "a port with one consumer lives with that consumer"; fallow `requireAllFiles`.
- From C3: the binary smoke test outside the repo (rule 20); `LeaseOwner`, `snapshot()` and `AbortSignal` on `acquire`; `contract.ts` as a second public file so `init` imports types and constants only.
- Judge fixes to C1: `Fs.write` mode, `makeTemporaryDirectory`, `Machine.randomId`, mutex stale recovery, dead-ticket cleanup, the stated nesting rule; fallow `boundaries.calls.forbidden` preferred over archgate regex for purity.

Rejected:
- C2's lazy `Entry.load()` registry: the binary bundles every package anyway, and no startup cost has been measured. A static array is simpler; revisit if `hancrafted markdown check` in a hook measures slow.
- C2's `node:fs` in every shell: contradicts HMOD-006, which the repo ships.
- C3's `git` and `testkit` packages, its 8-method `Git` port, `architecture/graph.json` (duplicates `zoneGlobs`) and its ADR renumbering (forces every adopter through retire).
- C3's promptfoo `exec:` provider: drops the metadata row `provider.ts` returns; C1's JS shim keeps it.

Not verified by anyone yet. Each becomes a planted-red or spike before anything depends on it:
1. fallow resolves `@hancrafted/*` workspace specifiers to zones; `boundaries.calls.forbidden` behaves as the schema says (U1).
2. `composite` + `noEmit` under `tsgo -b`; tsgo typechecks `with { type: 'file' }` imports (U1).
3. oxlint `no-restricted-imports` patterns in per-glob overrides (U1).
4. The slot pool under K concurrent verifies across repos, including sibling over-subscription under nesting (U2, measured).
5. The promptfoo `.mjs` shim calling the compiled binary, with trace context intact (spike before eval).

Decisions for the operator:
- A. **Decided (operator): HCODE-006 stays repo-only**, not in the shipped pack.
- ~~B. markdown's comment lines~~: resolved by the audit, codemod in U1, no exemption.
- C. **Decided (operator): release targets are macOS (darwin-arm64) and Windows (windows-x64) first.** Consequences: the Windows branches stay (the audit's Windows cut is reversed); `Proc`, `Fs` and `Machine.stateDirectory` need Windows behaviour (`%LOCALAPPDATA%\hancrafted`, `.cmd` shims, process-group kill); `slots`' mkdir mutex and pid liveness need a Windows check. Decided in U3 (operator): ship a linux-x64 binary as a CI target, so the CI `init` generates stays on `ubuntu-latest`.

U-1 revisions (2026-12-12): ADR direction reversed (packs in `packages/adr/packs`, repo syncs like a target); `slots` kept as designed but isolated behind kernel's `SlotPool`, an on/off flag and a one-line removal; audit cuts folded into §5 and §7 (`subtraction-audit.md`). The slot premise spike was stopped by the operator after one round (`packages/slots/docs/reports/slot-premise-spike.md`); its pool-on/off comparison moves to U2. Accepted by: operator (slots isolation, in chat); ADR reversal and cuts pending the operator's review of this diff.

U3a (2026-12-13): the embedded-assets path and the `adr` command, as built. Accepted by: pending the operator's review of this diff.
- **Assets port.** `Ports.assets` joins `fs`, `proc`, `clock` and `machine`. host holds `treeAssets(root)`, `embeddedAssets(table)` and `sourceTreeRoot()`; `nodePorts(assets = embeddedAssets({}))` takes the adapter, `memoryPorts({ assets })` seeds one table. One contract suite (`assets.contract.test.ts`) runs tree, embedded and memory. An unknown id throws; `list` skips dot files in the tree and sorts by code point.
- **One entry.** `dev.ts` is not built: the gate, the hooks and four test suites already spawn `main.ts` under node. `main.ts` picks the adapter by `process.versions.bun` and imports `embedded.generated.ts` dynamically, because node cannot load a `type: 'file'` import. The table carries `@ts-nocheck`: tsgo resolves each `type: 'file'` import as a module and rejects `.md`, `.d.ts` and `.rules.test.ts` files.
- **adr.** `packs.json` adds `projectOwned` (ids in a reserved domain that a project keeps, so retire never deletes HCODE-006). `adr sync` takes optional packs from `adrPacks` in `harness.config.json` and `--pack <id>`, registers the pack domains in `.archgate/config.json`, links with relative symlinks and removes the link of a retired or unscoped ADR. `AdrPorts` adds `machine`: a spawn needs `baseEnvironment()`. `Fs.link` takes a `string` target, since HADR-005 links are relative.

U3b (2026-12-13): the layout-aware pack ADRs and rule 6, as built. Accepted by: pending the operator's review of this diff.
- **`packageGlob`.** `harness.config.json` gains `packageGlob`: one folder glob or a list, `*` standing for one whole kebab-case folder name, default `src/packages/*`. verify does not read it (U3i), so a glob the rules accept never fails a verify run. The rules cannot import, so HMOD-001, HMOD-002 and HMOD-003 each read it through `ctx.readJSON` and compile it to a regular expression. A target with no key keeps the old behaviour: 24 files over every HMOD-001..004 and HCODE-004 verdict match between the old and the new rules, including a file directly in `src/packages/`.
- **What a Package is here.** A Package is a workspace package's `src` folder (`packages/<p>/src`), whose root files are the entry points. markdown's Packages are `packages/markdown/src/packages/*`, so its classifier and name rules apply as they did in its own repository. The list is explicit: HMOD-001 fails a file under `src/` that no entry names, so a new workspace package has to join `packageGlob` and `sourceGlobs` together.
- **Rewrites.** HMOD-001, HMOD-002 and HMOD-003 read `packageGlob`, and their `files:` and `paths:` match `**/src/**`. HMOD-003 was marked keep in §5, but its rule matched only `src/packages/`, so rule 6 had nothing to run on. HMOD-004 admits `node:path` and fails `path.resolve`, which reads the working directory. HMOD-005 only widens its `files:` and `paths:`. HMOD-006 names `packageGlob` and `gate: true` in `zoneGlobs`; the `host` zone carries `gate: true`. HTEST-003 states that the budget is measured inside a lease and that a breach fails the CI plans and warns locally. HCODE-004 registers `debt:`, whose target is a repo file, and HCODE-003 admits it as a marker.
- **Rule 6.** `ARCH-002` now has a rule, `kernel-types-only`: every file of `packages/kernel/src` is `*.types.ts` or `index.ts`, and `ctx.ast` returns an empty program for it once types are erased. HMOD-003 holds the contents of a types file.
- **Exemptions.** The newly live rules found 3 HMOD-001, 42 HMOD-002 and 52 HMOD-003 violations. The codemod fixed 41 HMOD-003 declarations in verify, slots and adr. `adrExemptions` bounds the rest: flat packages (kernel, host, cli) keep classified files at the src root (U3e), and markdown keeps its entry and two tests beside its Package folders (U3f). Both units are proposed, not yet scheduled.
- **Commit plan.** `adr sync --check` now runs in `verify commit`, so a hand-edited ADR fails at pre-commit.

U3c (2026-12-13): `hancrafted init` as built. Accepted by: pending the operator's review of this diff.
- **Pack reading is a function in adr's contract, not a process.** `adr/contract` exports `planPacks(assets, chosen)`, `retiredAdrFiles` and `holdsPackSources(trackedPaths)`, beside the types and `PACK_IDS`. `holdsPackSources` tells init's detect whether the repo tracks the pack sources; there init and update hand the pack paths to `adr sync` (ARCH-008 §2.2), and the packs layout stays private to adr. Running `adr sync` as a process would leave `render` with one opaque command and no file list, and the kernel `Proc` has no `self`. Because fallow resolves a re-export to its defining file, the contract zones list the files the contracts re-export (`adr:contract`, `verify:contract`); init's zone allows those zones and no `adr` or `verify` zone, so an import of either command is red.
- **Layout.** `src/index.ts` (the factory) and `src/<module>/` folders: `plan` (types, summary, typescript policy), `integrations` (15 pure plan builders, the registry, the preset, `planHarness`, `runHarness`), `apply` (the executor over `fs`, `proc` and `machine`), `detect`, `render`, `command` (argv, the install flow) and `prompt`. Only `src/prompt` imports `@clack/prompts` (oxlint). A plan builder takes a `Bundle` (the pack plan, the agent docs, the skills lock) that the shell loads through the `Assets` port, so plans stay pure. The `copyAsset` Action is gone: pack files are `writeFile` Actions.
- **Windows.** The branches stay: `normalizeLineEndings` is still an Action and `apply` runs through `Proc`, which has the win32 spawn. `Fs.write` takes an optional `mode` again (hooks are 755).
- **Skill scripts.** `setup-husky` is a planned write of `.husky/commit-msg` (the body the commit skill defines) plus `git config core.commentChar ;` when git's comment string starts with `#` (a new fact). `drive setup` still runs at apply time, because its binding and enforcers are derived from the installed skills, but its Action now declares the files it writes (`writes`), so `render` reports them with owner `script`.
- **Generated project.** Scripts call `hancrafted verify all|quick|commit|push` (the plan names are typed against `verify/contract`), hooks call `hancrafted verify commit|push --from-hook`, `check:docs` runs `hancrafted markdown check`, `test:mutation` runs `hancrafted verify mutation`. The seeded `harness.config.json` carries `"slots": "off"` and `hancraftedVersion`; the generated CI installs the linux-x64 binary at that version from a placeholder release URL (debt for U7). Every vitest config multiplies its timeouts by `HANCRAFTED_TIMEOUT_SCALE` through `vitest.timeout-scale.ts`.
- **Cut.** The npm self-install, exec/git/git-env, the verify and mutation copies, bundle and manifest reading, tsup, the capture and bundle-freshness remnants, the e2e, smoke and release-skill files, and `refreshLock` (the refresh script is not ported yet).
- **Parity.** `scripts/parity-init.ts` renders the binary into a temporary folder and compares it with `scripts/parity-init.baseline.json`, the render of typescript-ai-harness at its pinned commit that `scripts/parity-init-baseline.ts` writes. It fails on any tree or report difference its allowlist does not name with a reason, and on any allowlist entry no difference matches. It is a `build` plan step. The binary smoke runs `init --yes` from an empty folder with recording `npm`, `npx`, `gh` and `node` on the path and compares the binary's tree and commands with the source's.

U3e (2026-12-13): the ADR scope audit applied, as built. Accepted by: pending the operator's review of this diff.
- **Every plan but commit runs every ADR.** `archgate check` with no flag takes the files changed since `origin/main` and skips an ADR whose `files:` glob matches none of them. A violation in a file the diff does not touch therefore passed `verify all`, `push` and the CI `static` plan whenever `origin/main` resolved (measured: a docs-only diff ran 1 of 29 ADRs over a committed suppression directive). archgate 0.62 has no full-check flag, so those plans pass `--base refs/hancrafted/no-base`: an unresolvable base means no changed files and no skipped ADR. `commit` keeps the scoped run, since its diff is what is being committed. verify is shared, so generated targets get both forms.
- **`sourceGlobs` reach the rules.** `packages/adr/packs/adrs/*.ts`, `.archgate/adrs/*.ts`, `*.config.ts` and `vitest.setup.ts` joined the list; `rules.d.ts` stays out because archgate ships it. The U1 codemod stripped the 51 prose comments, the five HADR rule tests became the three describe blocks, and the forbidden snippets in the HCODE-002, HCODE-003, HCODE-005, HMOD-004 and HTEST-001 tests are built from parts so a rule does not flag its own fixture. A reason that outlived its comment moved to a name (`codePointCount`, `isAdrNamedRuleLink`) or to a `decision:` pointer.
- **Layout.** kernel, host and cli keep `index.ts`, `testing.ts`, `main.ts` and the generated table at the src root; the other 65 files sit in `src/lib`, and a file with no classifier gained `.impure`. HMOD-002 skips `*.generated.*`, ARCH-002 accepts a `.types.ts` file at any depth, and the HMOD-002 and HMOD-003 exemptions are gone.
- **Scope of the pack ADRs.** HDEP-002 reads the workspace manifests and allows `*` only for a dependency that names a workspace package. HDEP-001 and HDEP-002 `files:` and `paths:` include `packages/*/package.json`. HMOD-003 `paths:` is `**/src/**`, HADR-001 `paths:` is the ADR markdown, HTEST-003 `files:` is every `vitest*.config.*`. ARCH-002 `files:` is kernel and host, ARCH-003 `paths:` and ARCH-004 `files:` gain the root `package.json`. A target whose workspaces are not under `packages/` has its manifests read but not triggered on; frontmatter cannot derive the trigger from `workspaces`.
- **Exemption left.** `HMOD-001 packages/markdown/src/*.ts`, removed by U3f.

U3f (2026-12-13): markdown's src-root files into a Package, as built. Accepted by: pending the operator's review of this diff.
- **Where the three files went.** `src/index.ts`, `src/index.test.ts` and `src/conformance.test.ts` joined markdown's existing `cli` Package: `cli/index.ts` is the Command factory (a root file, so a public entry point), `cli/tests/markdown-command.test.ts` and `cli/tests/conformance.test.ts` are its scenarios. `.` in `@hancrafted/markdown`'s `package.json` names `./src/packages/cli/index.ts`, so the compose root imports are unchanged. `src` itself cannot join `packageGlob`, since Packages do not nest, and a test cannot sit at a Package root.
- **Why `cli`.** `CONTEXT.md` gives `cli` the command surface and the declared Module set, and the factory already imported only `cli`'s own lib files, so those imports became same-Package paths. A new Package would have had to reach `cli`'s private lib or add a second entry point there.
- **ARCH-001.** Decision 2.1 names the markdown path as the one place a command's factory is not `src/index.ts`, and its `files:` and `paths:` carry it. The other packages keep `src/index.ts`.
- **Exemptions.** `adrExemptions` is empty: every HMOD rule holds over every governed file with none. 16 planted violations turned red in U3, among them a source file, a barrel and a test file back at the markdown `src` root.
- **Proof.** The markdown project ran 85 files and 1109 tests before and after the move, and `parity-markdown` compares 12 of 12. The flat `src/<m>` layout of §7 stays optional.

U3d (2026-12-13): the repo-only HCODE-006, the generated `.fallowrc.json` and the exemption check, as built. Accepted by: pending the operator's review of this diff.
- **HCODE-006.** It had no file before this unit: `packs.json` listed it as `projectOwned` and nothing else named it. It is now a repo-only ADR in `.archgate/adrs/`, never in `packages/adr/packs`. `adr sync` neither writes nor retires it: three tests on the real catalog and a real folder pin that, and the manifest refuses a pack that also ships it.
- **Exemptions.** `adrExemptions` keeps its shape, because ten shipped rules read it as a list of globs per ADR. A sibling repo-only key, `adrExemptionUnits` (`{ "<ADR-ID>": "<unit id>" }`), carries the removing unit. The HCODE-006 rule `exemption-names-removing-unit` fails an exempted ADR with no unit, a unit that is not an id, a unit with no line in the audit todo, a unit whose line is ticked, and an entry for an ADR with no exemption. The unit is read from the todo and not the tsv: a unit that has not started has no tsv row yet. AGENTS.md says so.
- **Generator.** `scripts/gen-fallowrc.ts` (`npm run gen:fallowrc`, `--check` as the `gen-fallowrc` step) renders `.fallowrc.json` from `zoneGlobs` and `packageGlob` through `scripts/fallow-config.ts`, then formats it with the repo's own oxfmt, so `format:check` cannot disagree. Zone order is first-match order: `zoneGlobs` lists a narrower zone before a broader one, and the generator refuses a zone that an earlier zone already covers. A zone with a `/**` glob inside a Package area gets a `<zone>:pure` zone just before it; an `allow` entry also allows that name's pure zone; a zone and its pure zone allow each other. `calls.forbidden` bans `Date`, `Date.now`, `Math.random` and `process.*` in every pure zone and every zone that lists single files, and `process.*` in a Package zone that is not a gate and imports no other package's gate. The `markdown:foundation` zone now carries `gate: true`, which it is by ARCH-002; `cli` is free of the `process.*` ban because it imports `host`.
- **What changed in the file.** Order only, plus the self entries: fallow takes a same-zone import as allowed (measured: every self entry removed, 0 violations), so the generated rules no longer list a zone in its own `allow`. The normalised zones, rules and call bans of the old and the new file are equal (30, 30, 21), and `fallow list --boundaries` reports the same file count per zone, except `tooling` with the three new scripts.
- **Targets.** They do not get this generator. Init's template already renders a target's `.fallowrc.json` from the same `zoneGlobs`, for the `src/packages/<p>` layout; this one renders `packages/<p>/src` with the pure split and the call bans of this repository. A drift check for a target would be an init re-render and a diff, which is a feature of its own.
- **CI.** The generated workflow keeps every job on `ubuntu-latest` and installs the linux-x64 binary at the version `harness.config.json` pins, from the placeholder release URL that U7 replaces. The init tests assert both.

U6c-6 (2026-12-15): `hancrafted update`, as built. Accepted by: the operator accepted the command name and the two factories in the U6c rows; this section is pending the operator's review of this diff.
- **Command and placement.** `update` is a top-level command (`CommandName` gains `'update'`) built by a second factory in `packages/init`, code in `init/src/update/`. It stays out of a `packages/update` workspace, which would need an `update -> init` edge for init's planner and executors, and out of `verify`.
- **Ports.** `fs`, `proc`, `machine`, `assets`, `hash` and `clock`. Three ports grew for it: `Fs.readLink` (a link part is read as its own target), `Fs.readBytes` (a skill folder is hashed byte for byte) and `Hash.sha256(string | Uint8Array)`. The memory and node adapters share the contract suite.
- **Record.** `.hancrafted/manifest.json` and its schema are ARCH-006, its compatibility promise ARCH-007, the three policies and the decision table ARCH-008, the reach of `--force` and `--keep` ARCH-009, installed state ARCH-010, older repos ARCH-011, apply order and exit codes ARCH-012.
- **Base.** A repo with no manifest takes its base from the first git commit that holds `harness.config.json`, not from the oldest commit holding each part (U6c-4): a file added by hand after init is refused as unknown instead of replaced.
- **Proof in the build plan.** `scripts/template-fixed-point.ts` (T8) renders the full preset with the built binary and fails on any file oxfmt would change, so a digest never sees formatter churn. `scripts/update-e2e.ts` (T9) builds the binary at 744c3182, the last init that writes no manifest, from a `git archive` with the current `node_modules` layered under it, inits a scratch project offline with it (gh fails; npm and skills come from the cache and `.cache/adopter-eval-mirror`; U7f: a scenario that meets npm's ENOTCACHED, as on a CI runner whose cache holds only the current lockfile, prints a warning naming the request and runs once more with the network, and the step's output is shown on a pass), then runs `update --check` (exit 1, tree untouched), `update` (exit 0, manifest written), `update` (exit 0, tree clean) and `update --check` (exit 0). Both are `build`-plan steps only. T9 takes about 22 s, mostly the old init's `npm install`; the `push` plan stays untouched.

U6h (2026-12-16): `hancrafted init` on an existing repo, as built. Accepted by: pending the operator's review of this diff.
- **One decision table.** init no longer judges the plan with its own adapter (`apply/conflicts.*` is gone). `command/judge.impure.ts` calls update's `propose` with a setup built from the answers and a base of nothing (the adopt base), so `reconcile` and `decide`, the reshaped and skill-folder checks and the `--keep` handling are the ones update runs. The only init-side rules are filesystem facts that no part carries: a non-file at a planned path, a symbolic link at a path the plan edits, a file a plan command would rewrite, a dangling link at a seed path, the harness.config.json parts of a seed that already exists, the npm placeholders as known bases (`plan/placeholder-bases.pure.ts`; a base applies only to a part that still holds it, so any other value is `conflict unknown`), with husky chosen, a repository-local `core.hooksPath` other than `.husky/_`, read against the repository root (`command/hooks-path.pure.ts`, `conflict hooks core.hooksPath`), since `npx husky` and npm's `prepare` would point git away from the project's own hooks; a husky 8 `.husky` value gets its own way out (upgrade husky to 9), and a global or system value only prints a note, because it is the machine's, not the project's; and, with skills chosen, a repository-local `core.commentChar` or `core.commentString` that starts with `#` (`command/comment-char.pure.ts`, `conflict comment <key>`), since `git config core.commentChar ;` would replace it. The greenfield writer installs only the dev dependencies the proposal creates or replaces (`command/judged-installs.pure.ts`), so plain init and init `--keep` leave the same ranges in `package.json`; the manifest still records the whole plan.
- **Two writers, one judge.** With no `--keep`, `apply` writes as before (greenfield order, every command). With a `--keep`, the proposal goes to update's `writeAll` (`command: 'init'` for its rollback message), which writes files, installs, skills and labels and runs no plan command: `npx husky`, `drive setup`, `git config core.commentChar ;` and the line-ending pass (the skills effect folds the folders it restores). The run then prints each skipped command under `skipped:`, with an `npm install --save-dev` line for a pinned dev dependency a kept `package.json` leaves out (`command/skipped-commands.pure.ts`); `--check` with a keep prints the same list. The alternative, one writer for both, would move `npx husky`, `drive setup` and the line-ending pass into update's effects and change every greenfield init; the tradeoff is that a repo with a keep gets its hooks from its own `prepare` script.
- **Flags.** `--check` (no prompt, any tree, exit 1 on a conflict), `--integrations` (the preset less the others, no prompt), `--keep`. No `--force`: replacing a project's own file stays the operator's call.
- **Guard.** `assertCanApply` keeps the package manager and host stops; the existing-toolchain stop is gone, and a recorded `.hancrafted/manifest.json` stops init (`assertNotInitialised`).

Story 3 of issue 39 (2026-12-27): an unreleased pack. Accepted by: pending the operator's review of this diff.
- **`packs.json` can mark a pack `"unreleased": true`.** The binary does not carry its ADR files, and `main.ts` under node hides them unless the working folder is its own source tree (`releasedAssets`). A catalog without the files has no such pack, so only this repository, run from its own source, can select it in `adrPacks`; a file at `packages/adr/packs/packs.json` elsewhere changes nothing. `init` and `update` never offer it. Its ids stay out of `history` until the release, because a stem in `history` makes `adr sync` delete that file elsewhere. To release the pack, delete the mark and add its stems to `history`.
