---
title: Coverage of the architecture sketch
description: Where each statement of the architecture sketch lives today, which ones have no home yet, and the proposals that would give them one. Open it before you decide on a proposal or delete the sketch.
type: report
date: 2026-12-28
---

# Coverage of the architecture sketch

The architecture sketch was written before this repository was built. This report compares each of its statements with the ADRs, the visions and the code on 2026-12-28.

> [!IMPORTANT]
> **Result.** The sketch has 9 headings and 210 statements below them. The table covers all of them in 196 rows: 2 are held by a tenet, 69 by an ADR and 54 by the code, 37 are history, and 34 are gaps.
>
> The Maintainer decides on the nine proposals. They are only proposed, and no ADR file exists for any of them. The sketch can retire without a loss once each proposal is accepted or rejected.
>
> **Added on 2026-12-29:** the Maintainer accepted the nine proposals, number 6 with another answer for Windows. Numbers 1, 2 and 7 are ARCH-014, ARCH-015 and ARCH-016, and number 3 is section 3 of ARCH-002. Numbers 4, 5, 6 and 9 are decision records of `verify`, of the whole repository and of the slot pool. Number 8 is [a ticket](https://github.com/hancrafted/cli/issues/70). The text below is the state before that.

## Contents

- [The table](#the-table)
- [Conflicts between documents and code](#conflicts-between-documents-and-code)
- [Proposals for the Maintainer](#proposals-for-the-maintainer)
- [Before the sketch retires](#before-the-sketch-retires)
- [How this was checked](#how-this-was-checked)

## The table

The sketch has nine headings, but one heading holds up to 68 statements. So the table has a row for each heading and for each table row, named paragraph, code block and listed item below it. A name in quotes is the start of a paragraph that has no name of its own.

| Status | Meaning |
| --- | --- |
| tenet | A tenet of a vision holds it. |
| ADR | An ADR holds it. |
| code | The code, a config key or a guide such as `AGENTS.md` or a README holds it, and no ADR needs to. |
| history | It tells how something came about. Git and this report keep it. |
| gap | At least one part of it has no home, often the reason. The row names what holds the rest and the proposal for the part that is missing. |

The audit log in `.audit/` has some of the missing reasons. It does not count as a home, because it is sorted by date and nothing leads from the code to it.

**Differs** marks a place where the sketch contradicts the code of today. Line numbers are those of commit `f3ccf48f`. Some files have moved since then, and the paths here are the new ones.

| Section | What it says | Status | Where it lives now | Evidence |
| --- | --- | --- | --- | --- |
| hancrafted monorepo: architecture sketch | The title of the document. | history | Git keeps the sketch. | `docs/reports/architecture-sketch.md` |
| §0 "Status: draft for the operator's" | The sketch is a draft and nothing is implemented. | history | No home needed. | **Differs:** all nine packages exist, `package.json:4-14`. |
| §0 "Goal: one hancrafted binary (bun" | One binary takes over the markdown command, the init command and the eval harness. | ADR | ARCH-001 §1 | `packages/cli/src/main.ts:18-20`. **Differs:** a linux-x64 binary is built too, `package.json:24`. |
| §0 "Measured inputs (this checkout): markdown" | Line, import and test counts at the time of the import. | history | This report and git. | The counts describe December 2026 and nothing reads them. |
| 1. Package graph | Which packages exist and which may import which. | ADR | ARCH-003 | `harness.config.json:60` |
| §1 "npm workspaces, packages/`<name>`/. A workspace" | A workspace package is the unit of dependency, its `src` folder is one Package, and only its root files are public. | ADR | ARCH-003, Context, for the unit; HMOD-001 §1 and §2, HMOD-006 §1 | `harness.config.json:25-35` |
| §1 code block 1 | The dependency graph as a picture. | ADR | ARCH-003 §1 | The rule holds its own copy of the list: `.archgate/adrs/ARCH-003-workspace-package-graph.rules.ts:7-17` |
| §1 kernel | Holds types only: contracts, port interfaces and branded primitives. | ADR | ARCH-002 §1 | `packages/kernel/src/index.ts:1` |
| §1 host | Implements every port and is the only package with Node builtins. | ADR | ARCH-002 §2 | `packages/host/src/lib/node-ports.impure.ts:10-19` |
| §1 slots | Shares CPU leases between processes and can be removed. | ADR | ARCH-005 §1 and §5 | `packages/slots/src/index.ts:1-2` |
| §1 markdown | Checks a set of documents against its config. | code | `packages/markdown` | `packages/markdown/src/packages/cli/index.ts:5`. **Differs:** the command also has `index`, which the sketch does not name. |
| §1 adr | Owns the ADR packs, the check and the sync. | code | `packages/adr` | `packages/adr/src/command/args.pure.ts:3-4` |
| §1 init | Installs the harness into a project and updates it. | code | `packages/init` | `packages/init/src/index.ts:13-50` |
| §1 verify | Runs gate plans and mutation under leases. | code | `packages/verify` | `packages/verify/src/index.ts:9-33` |
| §1 eval | Runs skill evals on promptfoo. | code | `packages/eval` | `packages/eval/src/index.ts:57-77` |
| §1 cli | Routes the first word and composes the commands, with an entry file for bun and one for node. | ADR | ARCH-001 §3, ARCH-004 §2.4 | **Differs:** `dev.ts` was never built. `packages/cli/src/main.ts:12-16` serves both runtimes. |
| §1 Where the CPU scheduler lives | The pool is in `slots`, keeps one file per lease in the state directory, and `verify` and `eval` reach it only through the kernel interface. It shares out CPU slots and nothing else. | gap | ARCH-005 §1 and §4.3. Why it has no lease for a port or another single resource goes to [Proposal 5](#proposal-5-what-the-architecture-leaves-out). | `packages/kernel/src/lib/slots.types.ts:41-44`; each eval run picks its own port, `packages/eval/evals/harness/promptfoo/run.ts:140` |
| §1 code block 2 | The complete list of allowed edges. | ADR | ARCH-003 §1 and §2 | `harness.config.json:60`, `.fallowrc.json:282-285` |
| §1 "Each package has at most" | A package has at most two public files, `index.ts` and `contract.ts`. | ADR | HMOD-001 §2, ARCH-003 §1.3 | **Differs:** HMOD-001 §2.2 replaced the limit of two. A Package may have several narrow entry points, and only a barrel is forbidden. No check counts them. `host` exports `testing.ts`, and `packages/adr/src/contract.ts:1-10` exports functions and not only types and constants. |
| §1 "Never: domain → host (a" | No domain imports `host` or another domain, and a step that needs another command runs it as a process, so that the slot pool counts each lease in one way. | gap | ARCH-002 §2.3, ARCH-003 §1 and Do 2 hold the rule. The reason goes to [Proposal 5](#proposal-5-what-the-architecture-leaves-out). | Steps are commands: `packages/verify/src/plan/plans.pure.ts:174-191` |
| 2. Core types and signatures | The contracts between the packages. | code | `packages/kernel/src/lib/` | `packages/kernel/src/lib/ports.types.ts:90-97` |
| §2 code block 1 | The kernel types: brands, `Io`, `Command`, and the ports. | code | `packages/kernel/src/lib/` | `packages/kernel/src/lib/brand.types.ts:1-7`, `packages/kernel/src/lib/command.types.ts:3-15`. **Differs:** `tee` output and `Machine.home` do not exist, `symlink` is `link`, `realpath` is `realPath`, and the sketch lacks the `slot` command, `Clock.repeat`, `Machine.configDirectory`, `Machine.freeLoopbackPort` and `Lease.environment`. |
| §2 code block 1, the exit codes | 0 is success, 1 a failed gate, 2 a usage error, 3 a fault of the environment, and 130 and 143 a stop by a signal. | gap | The type holds only the numbers. ARCH-012 §2 defines them for `update`, and the README of markdown for its own command. The common meaning goes to [Proposal 8](#proposal-8-what-the-exit-codes-mean). | `packages/kernel/src/lib/brand.types.ts:7`, `packages/markdown/README.md:156`. **Differs:** `verify` and `eval` return 1 for every unexpected error and never 3, `packages/verify/src/command/verify-command.impure.ts:41-48` and `packages/eval/src/index.ts:69-74`. |
| §2 "Composition root (packages/cli). The two" | Both entry files differ only in where the assets come from. | ADR | ARCH-001 §3, ARCH-004 §2.4 | **Differs:** there is one entry file, `packages/cli/src/main.ts:12-16`. |
| §2 code block 2 | One file names every command factory and gives each only its ports. | ADR | ARCH-001 §3 | `packages/cli/src/lib/compose.impure.ts:25-41`. **Differs:** a record keyed by `CommandName` replaced the array, and each factory receives the whole `ports` object, which only its type narrows. |
| §2 "Domain package layout, shown for" | Every domain follows the layout of `verify`. | ADR | HMOD-001, HMOD-002 | `packages/init/src/index.ts:3-10` has the same shape. |
| §2 code block 3 | The folders of `verify`. | code | `packages/verify/src` | `packages/verify/src/plan/plans.pure.ts:148`. **Differs:** no package has a `tsconfig.json`; `command/`, `snapshot/`, `stamp/` and `skipped-hook/` came later. |
| §2 "Rule: .pure.ts takes data and" | Pure files take data and impure files take their ports. A port with one consumer stays with that consumer until a second package needs it. | gap | HMOD-004 holds the first part, and ARCH-002 §2.3 and Do 3 the second. No document says when a port moves to `kernel`: [Proposal 3](#proposal-3-when-a-port-belongs-to-the-kernel). | The practice exists: `packages/eval/evals/harness/ports.ts:24-26` keeps `Agent` local. |
| §2 code block 4 | `verify` runs a step only with a lease, and the interface and functions of the pool. | code | `packages/kernel/src/lib/slots.types.ts` | `packages/verify/src/schedule/exec-step.impure.ts:128`, `packages/slots/src/pool/grant.pure.ts:64-76`, `packages/slots/src/pool/reclaim.pure.ts:6-12` |
| §2 Slot profiles | A profile of the user sets the limits, because all repositories share one pool. It is kept in the config folder and not in the cache folder, and a bad one never fails a run. | gap | ARCH-005 §2.3 and `packages/slots/docs/product/use-the-slot-pool.md` hold all but the reason for the folder, which goes to [Proposal 9](#proposal-9-why-the-slot-pool-works-as-it-does). | `packages/cli/src/lib/slot-profile.pure.ts:6-9` |
| §2 Capacity | The capacity is a share of the cores, at least 1 and at most all but one. | code | `packages/cli/src/lib/slots-setting.pure.ts`; `packages/slots/docs/product/use-the-slot-pool.md` explains it | `packages/cli/src/lib/slots-setting.pure.ts:25-30`. |
| §2 Step sizes | How many slots a tool step and a test step ask for. | code | `packages/verify/src/schedule/cpu-request.pure.ts`; `packages/slots/docs/product/use-the-slot-pool.md` explains it | `packages/verify/src/schedule/cpu-request.pure.ts:6-18` |
| §2 Grant | A request starts when its minimum fits into the free slots and the idle cores, and otherwise waits. It then gets its full size, because a lease never grows. | gap | ARCH-005 §4.1 holds the rule and its Negative 5 the price. The reason for the full size goes to [Proposal 9](#proposal-9-why-the-slot-pool-works-as-it-does). | `packages/slots/src/pool/grant.pure.ts:46-54`, `packages/slots/src/pool/load-meter.impure.ts:4-6` |
| §2 The push reserve | Other work leaves some slots free for a push. | ADR | ARCH-005 §4.1 | `packages/slots/src/pool/grant.pure.ts:36-40` |
| §2 The valve | A request starts on an empty pool whatever the outside load is, because waiting there can free nothing and a gate that hangs is worse than a slow one. | gap | ARCH-005 §4.1 holds the rule ("lone"). The reason goes to [Proposal 4](#proposal-4-what-a-verify-run-proves). | `packages/slots/src/pool/grant.pure.ts:51`. A test name holds half of the reason: `packages/slots/src/pool/grant.test.ts:277`. |
| §2 Admission | A mutex of numbered generations guards every decision, and a live holder is never removed. It replaced a second lock that could let two processes in. | gap | ARCH-005 §4.3, §4.5 and Risk 1 hold the mutex. Why the second lock failed goes to [Proposal 9](#proposal-9-why-the-slot-pool-works-as-it-does). | `packages/slots/src/mutex/mutex.impure.ts:108-122`. ARCH-005 Risk 1 has the comparison of both locks. |
| §2 One decision per admission | The mutex holder grants for the whole queue. | ADR | ARCH-005 §4.2 and §4.5 | `packages/slots/src/pool/admission.impure.ts:137-147` |
| §2 Lost leases | A holder that lost its lease keeps running and queues again, and a coordination error never fails a run. | ADR | ARCH-005 §4.4 and Risk 6 | `packages/slots/src/pool/admission.impure.ts:52-81` |
| §2 Priority | A push comes before a commit and a commit before other work, first in, first out, with no backfill. | ADR | ARCH-005 §4.2, Negative 2 and Risk 4; `packages/slots/docs/product/how-the-slot-pool-works.md` for the tests that come first | `packages/slots/src/pool/grant.pure.ts:13-25`, `packages/verify/src/plan/plans.pure.ts:155-165` |
| §2 Tickets | Each waiter has one file, and a dead waiter never blocks the queue. | ADR | ARCH-005 §4.3 | `packages/slots/src/pool/reclaim.pure.ts:6-12` |
| §2 Nesting | A child process uses its parent's lease and never asks the pool. | ADR | ARCH-005 §3 | `packages/cli/src/lib/lease-pool.impure.ts:6-34`, `packages/cli/src/lib/inherited-lease.pure.ts:4-17` |
| §2 Slot pool isolation | The pool is optional and stays behind one interface. | ADR | ARCH-005 §1 and §5 | `packages/cli/src/lib/compose.impure.ts:56-61` |
| §2 One seam | Only `compose` imports the pool. | ADR | ARCH-005 §1, rule `slot-seam` | `packages/cli/src/lib/compose.impure.ts:6` |
| §2 Off switch | The order in which platform, variable, CI and config decide. | ADR | ARCH-005 §2 | `packages/cli/src/lib/slots-setting.pure.ts:17-23` |
| §2 Default off | The pool prevented no failure at up to 8 gates, so it is off until a run with 16 gates. | ADR | ARCH-005 §2.1 | **Differs:** the run with 16 gates took place on 2026-12-25 and the pool prevented failures there, see `packages/slots/docs/reports/slot-pool-load-tests.md:11`. This repository has it on, `harness.config.json:39`; the default elsewhere is still off. |
| §2 Windows is off | The pool stays off on Windows until a CI job there is green. | ADR | ARCH-005 §2.1 | `packages/cli/src/lib/slots-setting.pure.ts:18`. **Differs:** no Windows job exists. [Proposal 6](#proposal-6-the-platforms-that-hancrafted-is-released-for) settles whether one is wanted. |
| §2 Types stay honest | A step needs a lease with the pool on or off. | code | `packages/verify/src/schedule/exec-step.impure.ts` | `packages/verify/src/schedule/exec-step.impure.ts:128` |
| §2 Removal | What to delete when the pool goes. | ADR | ARCH-005 §5 | **Differs:** the list has grown since then, with the `slot` command and the profiles. The ADR has the current one. |
| §2 Measurement hook | The switch makes the comparison a test of one variable, and vitest gets as many workers as the lease has slots. | ADR | ARCH-005, Positive 2; HTEST-003 §2.2 | `packages/verify/src/budget/load.pure.ts:4` |
| §2 command markdown | The command keeps its own platform gate and its own layout. | ADR | ARCH-001 §2.1, ARCH-002 §2.2, HMOD-006 §3. The later move to the file system port is in the Exceptions of ARCH-001. | `harness.config.json:101-104` |
| §2 command init | `init` plans actions as data and then applies them, and undoes everything on a failure or a signal. | code | `packages/init/src/plan`, `packages/init/src/apply` | `packages/init/src/plan/plan.types.ts:41-54`, `packages/init/src/apply/apply.impure.ts:17-31` |
| §2 command update | `update` compares each part with a record and applies all or nothing. It is a second factory in `init`, and no gate runs it. | gap | ARCH-006 to ARCH-013 hold the behaviour. The placement and the reason why no gate runs it have no home: [Proposal 5](#proposal-5-what-the-architecture-leaves-out). | `packages/init/src/index.ts:33-50`; no plan names it, `packages/verify/src/plan/plans.pure.ts:148-170` |
| §2 command eval | A run writes small scripts that call the binary back, installs the skill from a commit, and reads its settings in one place. | code | `packages/eval/evals/harness`, `packages/cli/src/lib/eval-settings.pure.ts` | `packages/eval/evals/harness/promptfoo/run.ts:129-158`, `packages/eval/evals/harness/workspace.ts:47-70`, `packages/cli/src/lib/eval-settings.pure.ts:8-18` |
| §2 command adr | `check` runs archgate and `sync` writes the packs. | code | `packages/adr/src/command` | `packages/adr/src/check/archgate.impure.ts:39-64`. **Differs:** the command is `adr sync`, not `adr packs sync`. |
| §2 command slot | Shows the pool and sets the profile of the user. | code | `packages/slots/src/command` | `packages/cli/src/lib/compose.impure.ts:65-71` |
| §2 command verify | The plans, the pass stamp, the hooks that check commits in a temporary worktree, and the build lock. | gap | The code holds the behaviour. What a hook run proves, and when it fails closed or open, is written nowhere else: [Proposal 4](#proposal-4-what-a-verify-run-proves). | `packages/verify/src/snapshot/hook.impure.ts:20-37`, `packages/verify/src/stamp/stamp.impure.ts:67-84`, `packages/verify/src/schedule/build-lock.impure.ts:125-138` |
| 3. DIP, cohesion and SOLID, concretely | How the design principles apply here. | tenet | SA-01 and SA-03 for the principles; the rows below for what follows from them | `docs/vision/software-architecture.md` |
| §3 DIP | Domains depend on kernel interfaces, and only `cli` names both sides. | tenet | SA-01; enforced by ARCH-001 §3 and ARCH-002 §2 | `packages/cli/src/lib/compose.impure.ts:1-7` |
| §3 SRP / cohesion | Each package has one reason to change. Three choices follow: mutation stays in `verify`, `slots` is a package of its own, and the pack catalog is in `adr`. | gap | SA-03 holds the principle, and ARCH-003 §1 lists the packages. The reasons for the three choices go to [Proposal 5](#proposal-5-what-the-architecture-leaves-out). | `packages/verify/src/index.ts:28`, `packages/slots/src/index.ts:1-2`, `packages/adr/src/contract.ts:6` |
| §3 OCP | A new command, integration or gate step is an addition and changes no existing code. | code | ARCH-001, Do 1, for a command; the registry and `extraVerifySteps` for the rest | `packages/cli/src/lib/compose.impure.ts:27-41`, `packages/init/src/plan/registry.pure.ts:22-42`, `packages/verify/src/plan/plans.pure.ts:174-191` |
| §3 LSP | The real and the in-memory adapters pass one shared set of tests. | gap | The tests exist and no ADR asks for them: [Proposal 3](#proposal-3-when-a-port-belongs-to-the-kernel). | `packages/host/src/lib/ports-contract.test.ts:84`, `packages/host/src/lib/assets-contract.test.ts:63` |
| §3 ISP | Each shell names only the ports it uses, and the file system port answers instead of throwing. | gap | ARCH-002, Do 3, asks for `Pick<Ports, ...>`. No ADR says how the file system port answers: [Proposal 3](#proposal-3-when-a-port-belongs-to-the-kernel). | `packages/verify/src/snapshot/worktree.impure.ts:18`. **Differs:** only reads always answer. Writing and renaming can throw, `packages/host/src/lib/node-fs.impure.ts:69` and `packages/host/src/lib/node-fs.impure.ts:139`. |
| §3 Types do the work | The environment of a process is required, so that git variables do not leak into it, and so is a lease for a step. | gap | The types hold both rules. The reason for the environment goes to [Proposal 3](#proposal-3-when-a-port-belongs-to-the-kernel). | `packages/kernel/src/lib/ports.types.ts:25-34`, `packages/host/src/lib/base-environment.pure.ts:3-31` |
| §3 No Git port | Each domain has its own small git file, because they use different git commands. | gap | [Proposal 5](#proposal-5-what-the-architecture-leaves-out) | No git port is in `packages/kernel/src/lib/ports.types.ts:90-97`. |
| §3 No Prompt/TTY port | Prompts stay in one folder of `init`, and no port exists for them. | gap | oxlint holds the folder. The reason goes to [Proposal 5](#proposal-5-what-the-architecture-leaves-out). | `.oxlintrc.json:141` |
| §3 No async Fs | The file system port is synchronous. | gap | [Proposal 5](#proposal-5-what-the-architecture-leaves-out) | `packages/kernel/src/lib/ports.types.ts:7-21` |
| §3 No shared argv framework | Each domain parses its own arguments. | gap | ARCH-001 §2.3 holds who parses what. The reason goes to [Proposal 5](#proposal-5-what-the-architecture-leaves-out). | `packages/cli/src/lib/dispatch.pure.ts:23-28` |
| §3 No DI container, plugin loading, or dynamic command discovery | A static table is enough for one binary. | gap | [Proposal 5](#proposal-5-what-the-architecture-leaves-out) | `packages/cli/src/lib/compose.impure.ts:27-41` |
| §3 No Logger port | `io.out` and `io.err` are enough. | gap | ARCH-001 §2.2 holds the use of `Io`. The reason goes to [Proposal 5](#proposal-5-what-the-architecture-leaves-out). | `packages/kernel/src/lib/command.types.ts:3-7` |
| §3 No routing of node:path through host | `node:path` is allowed everywhere except `path.resolve`, which reads the working directory. | ADR | HMOD-004 §2.4 and §3.1, ARCH-002 §2.2 | `.oxlintrc.json:115` extends the ban to impure files. |
| §3 No harness-config package | `verify` owns the schema of `harness.config.json`. | gap | [Proposal 5](#proposal-5-what-the-architecture-leaves-out) | `packages/verify/src/plan/config.pure.ts:117-136` |
| 4. Enforcement: rule → mechanism → planted violation that must go red | Every rule has a check, and every check was seen to fail. | code | `AGENTS.md`, section "Gate"; the rows below have the rules | `package.json:18` runs the checks. |
| §4 rule 1 | Only `host` and the markdown gate import Node builtins. | ADR | ARCH-002 §2.2, HMOD-006 §3 | `.oxlintrc.json:60` |
| §4 rule 2 | No `process` and no `console` outside `host` and the entry file. | ADR | ARCH-001 §2.2 and Don't 2 | `.oxlintrc.json:86`, `.oxlintrc.json:117` |
| §4 rule 3 | The package edges equal the list. | ADR | ARCH-003 §2 | `.archgate/adrs/ARCH-003-workspace-package-graph.rules.ts:170` |
| §4 rule 4 | No import reaches into another package. | ADR | HMOD-006 §1 | The `exports` field stops it, for example in `packages/verify/package.json:5`. **Differs:** `.fallowrc.json` has no `publicFiles`, and TypeScript resolves with `bundler`, not `nodenext`, `tsconfig.base.json:4-5`. |
| §4 rule 5 | The directions inside a package come from `zoneGlobs`. | ADR | HMOD-006 §2, ARCH-003 §2.4 | `scripts/fallow-config.ts:179-202` |
| §4 rule 6 | `kernel` holds types only. | ADR | ARCH-002 §1, HMOD-003 §2 | `.archgate/adrs/ARCH-002-ports-in-kernel-adapters-in-host.rules.ts:11` |
| §4 rule 7 | No import cycles. | ADR | HDEP-003, HMOD-006 §2.2 | `.fallowrc.json:38-39` |
| §4 rule 8 | Pure files are pure. | ADR | HMOD-004 | `scripts/fallow-config.ts:58`, `.oxlintrc.json:192` |
| §4 rule 9 | The adapters match the ports. | ADR | ARCH-002 §2.1 | `packages/host/src/lib/node-ports.impure.ts:18`. The shared tests are in the row "LSP". |
| §4 rule 10 | A process always gets an explicit environment. | code | `packages/kernel/src/lib/ports.types.ts`; [Proposal 3](#proposal-3-when-a-port-belongs-to-the-kernel) gives it a rule | `packages/kernel/src/lib/ports.types.ts:29` |
| §4 rule 11 | No heavy step runs outside a lease. | code | `packages/verify`, `packages/cli` | `packages/verify/src/schedule/exec-step.impure.ts:128`, `packages/cli/src/lib/pool-capacity.slow.test.ts:130` |
| §4 rule 12 | Assets come only from the generated table. | ADR | ARCH-004 §2 and §3 | `harness.config.json:337` |
| §4 rule 13 | The binary behaves like the source. | code | The steps `parity-markdown`, `parity-init` and `binary-smoke` | `harness.config.json:281`, `harness.config.json:353`, `harness.config.json:436` |
| §4 rule 14 | Limits for complexity, function length, parameters, depth and file length. | code | `.oxlintrc.json` | `.oxlintrc.json:30-54`. HCODE-001 §1 names the tool and not the numbers. |
| §4 rule 15 | No unused export, file or dependency. | code | `knip.json`, `.fallowrc.json` | `knip.json:8`, `harness.config.json:255` |
| §4 rule 16 | The pure eval files do no I/O, and the core of the harness knows no agent. | ADR | HMOD-004; the zones hold the rest | `harness.config.json:185-195`, `.oxlintrc.json:282` |
| §4 rule 17 | Every command is registered and every name has a package. | code | `packages/cli/src/lib/compose.impure.ts` | `packages/cli/src/lib/compose.impure.ts:25`, `packages/cli/src/lib/compose.test.ts:32` |
| §4 rule 18 | ADR shape, links, suppressions, comments, names and test shape. | ADR | HADR-001 to HADR-006, HCODE-002 to HCODE-005, HTEST-001 and HTEST-002 | archgate runs them: `packages/verify/src/plan/plans.pure.ts:42-49` |
| §4 rule 19 | Every source file is in a zone. | code | `.fallowrc.json` | `.fallowrc.json:604`, `scripts/fallow-config.ts:198` |
| §4 rule 20 | The binary reads nothing from the source tree. | ADR | ARCH-004 §2.3 | `scripts/binary-smoke.ts:20`. **Differs:** the binary carries 27 ADRs, not 23. |
| §4 rule 21 | Only `cli` imports the pool. | ADR | ARCH-005 §1.2 | `harness.config.json:237-239` |
| §4 rule 22 | Plans behave the same with the pool on and off. | ADR | ARCH-005 §2.2 and §5.1 | `packages/cli/src/lib/pool-equivalence.test.ts:50` |
| §4 rule 23 | The synced ADR copies equal the packs. | gap | The gate step holds it and no ADR asks for it: [Proposal 2](#proposal-2-adr-packs-are-a-product-that-this-repository-installs). | `harness.config.json:313`. **Differs:** the step runs in the plan `commit` too. |
| §4 rule 24 | Every exemption names an open unit that removes it. | ADR | HCODE-006 §3 | `harness.config.json:37-38`; both lists are empty today. |
| §4 rule 25 | `.fallowrc.json` equals the generated one. | ADR | ARCH-003 §2.4 | `harness.config.json:345` |
| §4 rule 26 | No pack ships HCODE-006. | code | The tests of the shipped packs | `packages/adr/src/catalog/shipped-packs.test.ts:101`. [Proposal 2](#proposal-2-adr-packs-are-a-product-that-this-repository-installs) gives it a rule. |
| §4 "Each planted line goes in" | A rule counts as enforced after its planted violation was seen to fail. | code | `AGENTS.md`, section "Gate" | "Before you trust a check that passed, break what it guards and watch it fail." |
| 5. ADR set (47 → 31: 23 synced pack ADRs + 8 repo-only): packs are a product, this repo syncs them | The packs are the source, and this repository installs them like any other project. | gap | Only `AGENTS.md` says it in prose: [Proposal 2](#proposal-2-adr-packs-are-a-product-that-this-repository-installs). | **Differs:** the set has 45 ADRs today, 30 from packs and 15 of this repository. |
| §5 "Direction reversed in U-1 (subtraction" | The source of a shipped ADR is `packages/adr/packs/`, the copies are committed, and ADRs of this repository are never packed. | gap | [Proposal 2](#proposal-2-adr-packs-are-a-product-that-this-repository-installs) | `packages/adr/packs/packs.json:11`, `packages/adr/src/catalog/pack-sources.pure.ts:3-7` |
| §5 "Shipped pack (23; synced here" | The pack has 23 ADRs, and three overlaps between ADRs and tools are still to be decided. | code | `packages/adr/packs/packs.json` | `packages/adr/packs/packs.json:11-55`. **Differs:** four packs exist: `core` with 17, `hmod` with 6, `evl` with 4, and `hdoc` with 3 that is not released. fallow took over the call bans, `scripts/fallow-config.ts:58`. HADR-002 and HMOD-001 kept their rules beside the other tool. |
| §5 HADR-001 · HADR-002 · HADR-003 · HADR-004 · HADR-005 · HADR-006 | How an ADR is written, linked and enforced. | ADR | HADR-001 to HADR-006 | `packages/adr/packs/packs.json:17-22` |
| §5 HCODE-001 · HCODE-002 · HCODE-003 · HCODE-004 · HCODE-005 | Toolchain, suppressions, comments, markers and names. | ADR | HCODE-001 to HCODE-005 | `packages/adr/packs/packs.json:23-27` |
| §5 HDEP-001 · HDEP-002 · HDEP-003 | Which dependency may come in, at which version, in which direction. | ADR | HDEP-001 to HDEP-003 | `packages/adr/packs/packs.json:28-30` |
| §5 HMOD-001 · HMOD-002 · HMOD-003 · HMOD-004 · HMOD-005 · HMOD-006 | Layout, file classifiers and package borders. | ADR | HMOD-001 to HMOD-006 | `packages/adr/packs/packs.json:40`. **Differs:** the shell that "takes its ports as arguments" stands in ARCH-002 §2.3 and not in HMOD-005. |
| §5 HTEST-001 · HTEST-002 · HTEST-003 | Determinism, shape and lanes of tests, with a limit of 3 s. | ADR | HTEST-001 to HTEST-003 | **Differs:** this repository allows 10 s, `harness.config.json:48`. See [Conflicts](#conflicts-between-documents-and-code). |
| §5 ARCH-001 · ARCH-002 · ARCH-003 · ARCH-004 · ARCH-005 | Binary, ports, graph, assets and pool. | ADR | ARCH-001 to ARCH-005 | `.archgate/adrs/ARCH-001-one-binary-one-command-contract.md:22` |
| §5 ARCH-006 | Hooks and CI of this repository run `hancrafted` itself. | gap | It was planned and never written: [Proposal 1](#proposal-1-this-repository-gates-itself-with-its-own-source). | `.husky/pre-commit:2`, `.husky/pre-push:2`, `.github/workflows/ci.yml:146`. **Differs:** ARCH-006 is the update manifest today. |
| §5 MD-001 · HCODE-006 | Conformance fixtures, and the record of shortcuts. | ADR | MD-001, HCODE-006 | `.archgate/adrs/MD-001-conformance-fixtures.md`, `.archgate/adrs/HCODE-006-escalated-tech-debt.md:28` |
| §5 markdown | What became of the 15 ADRs of the markdown repository. | history | Their rules are in the ADRs above. | The targets that the sketch names all exist in `.archgate/adrs/`. |
| §5 eval | What became of the 10 ADRs of the skills repository. SKL-001 to SKL-003 went to `hancrafted/skills`, which owned the skills. | gap | [Proposal 7](#proposal-7-what-a-skill-in-this-repository-must-look-like) | **Differs:** the skills are in this repository now, and `skills/markdown-harness.config.yaml:1` cites the missing SKL-001. The four open rules are settled: EVL-004 §1 and §2, HTEST-003 §1.4, and two that no code needs any more. |
| §5 init | The 22 ADRs of init became the pack. | history | `packages/adr/packs/` | `packages/adr/packs/packs.json:11` |
| §5 "Package-scoped by glob: MD-001 (markdown)," | Which ADRs apply to one package only, and no package is exempt from the comment rule. | code | The `files:` of each ADR, and `sourceGlobs` | `harness.config.json:3-24`, `harness.config.json:37` |
| 6. Root tooling layout | One set of tools at the root. | ADR | HCODE-001 | `package.json:55` |
| §6 code block 1 | The files at the root and what each does. | code | The root folder | **Differs:** `package.json:18` has gate scripts; `tsconfig.json:7` lists folders and has no project references; `vitest.build.config.ts`, `vitest.mutation.config.ts`, `nightly.yml`, `security.yml` and `parity-adr.ts` do not exist; CI runs `static`, `unit` and `build` as jobs, `.github/workflows/ci.yml:146`, `.github/workflows/ci.yml:194`, `.github/workflows/ci.yml:247`. |
| §6 "Per package (only): package.json (name," | A package has a manifest with no scripts and no dev dependencies, and a `tsconfig.json`. | code | `packages/*/package.json` | **Differs:** manifests have `devDependencies`, as ARCH-003 §1.5 asks, and no package has a `tsconfig.json`. No manifest has scripts. |
| §6 "Deleted per package: .archgate/ .husky/" | Tool configs of the imported repositories were removed. | history | Git | No package has its own `.archgate/`, `.husky/` or `.github/` folder. |
| 7. Migration fit | How much of the imported code survives. | history | Git and `.audit/` | The migration is over. |
| §7 "Survival percentages are estimates from" | The percentages are estimates. | history | No home needed. | The migration is over. |
| §7 markdown | Which markdown files move unchanged. | history | Git | The package kept its layout, `harness.config.json:101-118`. |
| §7 markdown, the cuts | What was deleted from markdown. | history | `docs/reports/subtraction-audit.md` | The assess hook became a flag of the command: `packages/markdown/src/packages/cli/lib/run/assess-hook.pure.ts:18` |
| §7 init | Which init files survive and which move to `verify`, `adr` and `host`. | history | Git | `packages/verify/src/plan/plans.pure.ts:148` |
| §7 init, the cuts | What was deleted from init: installing itself, scripts at apply time, the test lock. | history | `docs/reports/subtraction-audit.md` | `hancraftedVersion` replaced installing itself: `harness.config.json:477` |
| §7 eval | Which eval files survive. | history | Git and `scripts/eval-strip/keep.txt` | `harness.config.json:444`. **Differs:** the skills and suites that the sketch leaves in `hancrafted/skills` are in `skills/` and `evals/skills/` now. |
| §7 eval, the cuts | What was deleted from eval, with `traces.json` and the `Agent` port on the list. | history | `docs/reports/subtraction-audit.md` | **Differs:** both still exist, `packages/eval/evals/harness/ports.ts:24-26` and `packages/eval/evals/README.md:33`. `hancrafted eval view` was not built; `package.json:47` has a script instead. |
| §7 "Order (fits the existing U1..U7):" | The order of the work. | history | `.audit/hancrafted-monorepo.todo.md` | The units are done. |
| 8. Arena synthesis and open items | How the design was chosen and what changed later. | history | `docs/reports/architecture-arena/` | The parts that still hold are in the rows below. |
| §8 "Base: candidate 1 (Opus). Cross-judge" | Which candidate won and with what score. | history | `docs/reports/architecture-arena/` | The files are in this repository. |
| §8 From C2 | Narrow factories, the markdown gate, the load-aware grant, the CI bypass and the rule for a port with one consumer. | ADR | ARCH-001, ARCH-002, ARCH-005 | Only the rule for a port is open, see the row "Rule: .pure.ts takes data and". |
| §8 From C3 | The smoke test of the binary, the lease owner and `contract.ts`. | ADR | ARCH-003 §1.3, ARCH-004 §2.3; the code has the lease owner | `packages/kernel/src/lib/slots.types.ts:14-19` |
| §8 Judge fixes to C1 | Small corrections to the ports and the pool. | code | `packages/kernel/src/lib/ports.types.ts` | `packages/kernel/src/lib/ports.types.ts:69` |
| §8 Rejected: C2's lazy Entry.load | No lazy loading of commands before a slow start was measured. | gap | [Proposal 5](#proposal-5-what-the-architecture-leaves-out) | `packages/cli/src/lib/compose.impure.ts:75-78` |
| §8 Rejected: C2's node | No Node builtins in the impure files of a domain. | ADR | HMOD-006 §3, ARCH-002 §2.2 | `.oxlintrc.json:60` |
| §8 Rejected: C3's git and testkit packages | No packages for git and for test tools, no second file with the graph, no renumbering of the ADRs. | gap | [Proposal 5](#proposal-5-what-the-architecture-leaves-out) | The workspaces in `package.json:4-14` have neither. |
| §8 Rejected: C3's promptfoo exec | promptfoo reaches the binary through a script, because its `exec:` provider drops the metadata. | gap | [Proposal 5](#proposal-5-what-the-architecture-leaves-out) | `packages/eval/evals/harness/promptfoo/run.ts:83-87` |
| §8 Not verified 1 | Does fallow map workspace imports to zones? | history | Answered: yes. | An import of `verify`, planted in markdown for this report, failed: "markdown → verify". |
| §8 Not verified 2 | Does TypeScript accept `composite` with `noEmit`, and imports of files? | history | Answered by avoiding both. | `tsconfig.json:7` has no references, and ARCH-004 §2.4 loads the table dynamically. |
| §8 Not verified 3 | Do oxlint import bans work for each folder? | history | Answered: yes. | `.oxlintrc.json:119-215`, `scripts/oxlint-import-rules.test.ts:51` |
| §8 Not verified 4 | Does the pool hold with many gates at once? | history | Answered by the load tests of the slot pool. | `packages/slots/docs/reports/slot-pool-load-tests.md:11` |
| §8 Not verified 5 | Can the promptfoo script call the compiled binary and keep the trace? | history | Answered: yes. | `packages/eval/evals/harness/promptfoo/shim.slow.test.ts:73`, `harness.config.json:468` |
| §8 decision A | HCODE-006 stays out of the packs. | code | The tests of the shipped packs | `packages/adr/src/catalog/shipped-packs.test.ts:101`, and [Proposal 2](#proposal-2-adr-packs-are-a-product-that-this-repository-installs) |
| §8 decision B | markdown gets no exemption from the comment rule. | code | `harness.config.json` | `harness.config.json:37` |
| §8 decision C | Release for macOS and Windows first, and build a Linux binary for CI. | gap | [Proposal 6](#proposal-6-the-platforms-that-hancrafted-is-released-for) | **Differs:** only darwin-arm64 and linux-x64 are released, `.github/workflows/release.yml:81` and `README.md:36`. No later decision about Windows was found. |
| §8 U-1 | The direction of the ADR packs was reversed and the pool was isolated. | history | ARCH-005, and [Proposal 2](#proposal-2-adr-packs-are-a-product-that-this-repository-installs) | The rows of §2 and §5 hold the content. |
| §8 U3a | Assets and the `adr` command as built. | history | The three rows below | ARCH-004 |
| §8 U3a: Assets port | Two adapters serve the assets, and an unknown id throws. | ADR | ARCH-004 §1 | `packages/host/src/lib/assets-contract.test.ts:63` |
| §8 U3a: One entry | There is no `dev.ts`, and `main.ts` picks the adapter. | ADR | ARCH-004 §2.4 | `packages/cli/src/main.ts:12-16` |
| §8 U3a: adr | `packs.json` has a list `projectOwned`, and `sync` registers domains and links. | code | `packages/adr/src/sync` | `packages/adr/src/sync/plan.pure.ts:59`. **Differs:** `projectOwned` no longer exists in `packages/adr/packs/packs.json`. |
| §8 U3b | The pack ADRs learned the layout of workspaces. | history | The rows below | HMOD-001 |
| §8 U3b: packageGlob | A config key says where the Packages are. | ADR | HMOD-001 §1 | `harness.config.json:25-35` |
| §8 U3b: What a Package is here | The `src` folder of a workspace is a Package, and markdown has its own. | code | `harness.config.json` | `harness.config.json:25-35` |
| §8 U3b: Rewrites | Which ADRs changed and how. | ADR | HMOD-001 to HMOD-006, HTEST-003, HCODE-004 | `packages/adr/packs/packs.json:40` |
| §8 U3b: Rule 6 | A rule checks that `kernel` holds types only. | ADR | ARCH-002 §1 | `.archgate/adrs/ARCH-002-ports-in-kernel-adapters-in-host.rules.ts:11` |
| §8 U3b: Exemptions | How many violations the new rules found. | history | Git | **Differs:** no exemption is left, `harness.config.json:37`. |
| §8 U3b: Commit plan | `adr sync --check` runs before a commit. | code | `harness.config.json` | `harness.config.json:313` |
| §8 U3c | `init` as built. | history | The rows below | `packages/init/README.md` |
| §8 U3c: Pack reading is a function in adr's contract, not a process | `init` calls a function of `adr` so that it can list the files it will write. | gap | ARCH-003 §1.3 and ARCH-008 §2.2 allow it. The reason goes to [Proposal 5](#proposal-5-what-the-architecture-leaves-out), because ARCH-003, Do 2, asks for a process elsewhere. | `packages/adr/src/contract.ts:6` |
| §8 U3c: Layout | The folders of `init`, and plan builders that are pure. | code | `packages/init/src` | `packages/init/src/plan/registry.pure.ts:22-42`. **Differs:** there are 19 integrations, not 15. |
| §8 U3c: Windows | The code for Windows stays. | code | `packages/host`, `packages/init` | `packages/host/src/lib/node-proc.impure.ts:13-19`, `packages/init/src/apply/line-endings.impure.ts:59`. [Proposal 6](#proposal-6-the-platforms-that-hancrafted-is-released-for) says what it is for. |
| §8 U3c: Skill scripts | Files that a script writes are declared in the plan. | code | `packages/init/src/integrations` | `packages/init/src/integrations/skills.pure.ts:100` |
| §8 U3c: Generated project | What a new project gets: scripts, hooks, the pool off, a pinned version. | code | `packages/init/src/plan`, `packages/init/README.md` | `packages/init/src/plan/build-plan.pure.ts:34-39`. **Differs:** the release address is real now, `packages/init/src/integrations/github-ci-steps.pure.ts:8`. |
| §8 U3c: Cut | What was removed from `init`. | history | Git | `packages/init/src` has none of it. |
| §8 U3c: Parity | The rendered project is compared with a stored one. | code | `scripts/parity-init.ts` | `scripts/parity-init.allowlist.json`, `harness.config.json:436` |
| §8 U3e | The scope of each ADR was corrected. | history | The rows below | `harness.config.json:3-24` |
| §8 U3e: Every plan but commit runs every ADR | archgate has no flag for a full check, so the plans name a base that never resolves. | gap | The code has the value. The reason goes to [Proposal 4](#proposal-4-what-a-verify-run-proves). | `packages/verify/src/plan/plans.pure.ts:31-49`. **Differs:** only `all`, `push` and `static` run every ADR. `quick`, `unit`, `nightly` and `build` do not run archgate, `packages/verify/src/plan/plans.pure.ts:148-170`. |
| §8 U3e: sourceGlobs reach the rules | The rules also check scripts, configs and the ADR rules themselves. | code | `harness.config.json` | `harness.config.json:3-24` |
| §8 U3e: Layout | `kernel`, `host` and `cli` keep classified files in `src/lib`. | ADR | HMOD-002, ARCH-002 §1.2 | `packages/kernel/src/lib/ports.types.ts:90` |
| §8 U3e: Scope of the pack ADRs | Which files trigger which ADR. | ADR | The frontmatter of HDEP-001, HDEP-002, HMOD-003, HTEST-003, ARCH-002 to ARCH-004 | The `files:` and `paths:` of each ADR |
| §8 U3e: Exemption left | One exemption for markdown is left. | history | Git | **Differs:** none is left, `harness.config.json:37`. |
| §8 U3f | The root files of markdown moved into a Package. | history | The rows below | ARCH-001 §2.1 |
| §8 U3f: Where the three files went | The factory and two tests are in the Package `cli`. | code | `packages/markdown` | `packages/markdown/src/packages/cli/index.ts:5` |
| §8 U3f: Why cli | The Package `cli` owns the command surface. | code | `packages/markdown/GLOSSARY.md` | `packages/markdown/GLOSSARY.md:106-108`, `packages/markdown/GLOSSARY.md:145` |
| §8 U3f: ARCH-001 | The ADR names the path of markdown as the one exception. | ADR | ARCH-001 §2.1 | `.archgate/adrs/ARCH-001-one-binary-one-command-contract.md:27` |
| §8 U3f: Exemptions | No exemption is left. | code | `harness.config.json` | `harness.config.json:37` |
| §8 U3f: Proof | Test counts before and after the move. | history | Git | The numbers describe one day. |
| §8 U3d | HCODE-006, the generated zones and the check of exemptions. | history | The rows below | HCODE-006 |
| §8 U3d: HCODE-006 | It is an ADR of this repository, and `sync` neither writes nor deletes it. | code | The tests of the shipped packs | `packages/adr/src/catalog/shipped-packs.test.ts:133`, `packages/adr/src/catalog/shipped-packs.test.ts:262` |
| §8 U3d: Exemptions | A second key names the unit that removes an exemption. | ADR | HCODE-006 §3 | `harness.config.json:38` |
| §8 U3d: Generator | How the zones are generated, and that a narrower zone comes first. | code | `scripts/fallow-config.ts`; `AGENTS.md`, section "Gate", gives the reason for the order | `scripts/fallow-config.ts:146-154`, `scripts/fallow-config.ts:173-177` |
| §8 U3d: What changed in the file | The generated file equals the old one. | history | Git | It was compared once. |
| §8 U3d: Targets | Other projects get no generator, because init already renders their file. | code | `packages/init/src/integrations` | `packages/init/src/integrations/fallow-zones.pure.ts:88`. **Differs:** the sketch lacks a check for drift in other projects. `hancrafted update --check` does that today, ARCH-012 §2. |
| §8 U3d: CI | Generated CI runs on Linux with the pinned binary. | code | `packages/init/src/integrations` | `packages/init/src/integrations/github-ci-steps.pure.ts:8-9`, and [Proposal 6](#proposal-6-the-platforms-that-hancrafted-is-released-for) |
| §8 U6c-6 | `update` as built. | history | The rows below | ARCH-006 to ARCH-013 |
| §8 U6c-6: Command and placement | `update` is a second factory in `init` and stays out of `verify`. | gap | [Proposal 5](#proposal-5-what-the-architecture-leaves-out) | `packages/init/src/index.ts:33-50` |
| §8 U6c-6: Ports | Three ports grew for `update`. | code | `packages/kernel/src/lib/ports.types.ts` | `packages/kernel/src/lib/ports.types.ts:86-88` |
| §8 U6c-6: Record | Which ADR holds which part of `update`. | ADR | ARCH-006 to ARCH-012 | ARCH-013 came later and holds `--adopt`. |
| §8 U6c-6: Base | A project with no record takes its base from the init commit. | ADR | ARCH-011 §1 | `packages/init/src/update/bootstrap.impure.ts:41` |
| §8 U6c-6: Proof in the build plan | Two build steps prove that an update of an old project works. | code | `scripts/` | `scripts/template-fixed-point.ts`, `scripts/update-e2e.ts`, `harness.config.json:419-427` |
| §8 U6h | `init` on an existing project. | history | The rows below | `packages/init/README.md:107` |
| §8 U6h: One decision table | `init` judges with the table of `update` and adds a few checks of its own. | ADR | ARCH-008, and the README of `init` | `packages/init/src/command/judge.impure.ts:70-90`, `packages/init/README.md:109` |
| §8 U6h: Two writers, one judge | With `--keep`, `init` writes through `update` and names the commands that it skipped. | gap | `packages/init/README.md` holds the behaviour. Why there are two writers goes to [Proposal 5](#proposal-5-what-the-architecture-leaves-out). | `packages/init/README.md:116`, `packages/init/src/command/init-command.impure.ts:119-126` |
| §8 U6h: Flags | `init` has `--check`, `--integrations` and `--keep`, and no `--force`. | code | `packages/init/src/command`; `packages/init/README.md` gives the reason for the missing `--force` | `packages/init/src/command/args.pure.ts:6-7`, `packages/init/README.md:116` |
| §8 U6h: Guard | `init` stops for another package manager or host, and for a project that has a record. | code | `packages/init/src/detect` | `packages/init/src/detect/guard.pure.ts:11-58` |
| §8 Story 3 of issue 39 | A pack can be marked as not released. | history | The row below | ARCH-004 §2.2 |
| §8 Story 3 of issue 39: packs.json can mark a pack "unreleased": true | The binary does not carry such a pack, and only this repository can select it. | ADR | ARCH-004 §2.2 and §2.4 | `packages/adr/src/catalog/catalog.impure.ts:25-65`. How to release it goes to [Proposal 2](#proposal-2-adr-packs-are-a-product-that-this-repository-installs). |

## Conflicts between documents and code

The comparison found four contradictions that the retirement of the sketch does not solve.

| Conflict | Where | Suggested fix |
| --- | --- | --- |
| HTEST-003 says that each fast test MUST finish within 3 s. This repository allows 10 s, because its slowest tests start processes and need up to 4.5 s alone (commit `adcd71a3`). | HTEST-003 §1.1 and §2.1, `harness.config.json:48` | Let HTEST-003 name the key `testBudgetMilliseconds` with 3 s as its default, as HADR-001 §2.2 asks for values that differ between projects. |
| ARCH-005 says that the pool prevented no failure and stays off "until a run at 16 concurrent runs says otherwise". That run took place: 128 of 128 gates passed with the pool on and 17 of 64 with it off. | ARCH-005, Context; `packages/slots/docs/reports/slot-pool-load-tests.md:11` | Correct the Context. The default for other projects can stay off, because the difference appears only above 10 gates per repository. |
| The README of `init` tells users that a Windows build exists and that Windows is supported. None is released. | `packages/init/README.md:27` and `packages/init/README.md:212-214` | Settle [Proposal 6](#proposal-6-the-platforms-that-hancrafted-is-released-for), then correct both places. |
| The config for skills cites SKL-001, SKL-002 and SKL-003 as its reasons. These ADRs are not in this repository. | `skills/markdown-harness.config.yaml:1` | Settle [Proposal 7](#proposal-7-what-a-skill-in-this-repository-must-look-like). |

## Proposals for the Maintainer

Every proposal has the status **proposed**.

| Proposal | Form | Recommendation |
| --- | --- | --- |
| [1](#proposal-1-this-repository-gates-itself-with-its-own-source) This repository gates itself with its own source | ADR of this repository | Accept |
| [2](#proposal-2-adr-packs-are-a-product-that-this-repository-installs) ADR packs are a product that this repository installs | ADR of this repository | Accept |
| [3](#proposal-3-when-a-port-belongs-to-the-kernel) When a port belongs to the kernel | Change to ARCH-002 | Accept |
| [4](#proposal-4-what-a-verify-run-proves) What a verify run proves | Technical decision record | Make it a decision record |
| [5](#proposal-5-what-the-architecture-leaves-out) What the architecture leaves out | Technical decision record | Make it a decision record |
| [6](#proposal-6-the-platforms-that-hancrafted-is-released-for) The platforms that hancrafted is released for | Product decision record | Make it a decision record, after a choice about Windows |
| [7](#proposal-7-what-a-skill-in-this-repository-must-look-like) What a skill in this repository must look like | ADR of this repository | Accept, in a shorter form than the old ADRs |
| [8](#proposal-8-what-the-exit-codes-mean) What the exit codes mean | Change to ARCH-001 | Accept |
| [9](#proposal-9-why-the-slot-pool-works-as-it-does) Why the slot pool works as it does | Technical decision record | Make it a decision record |

### Proposal 1: This repository gates itself with its own source

**Context.** The sketch planned an ADR about this as ARCH-006, but it was never written, and that number now belongs to the update manifest. Today the hooks and `npm run gate` start `packages/cli/src/main.ts`, and CI builds the binary from the commit that it tests. Three options exist:

1. **Use an installed release.** It is simple, but an installed release can be older than the config and refuse it, and a bug in the gate shows only after a release.
2. **Write separate scripts for this repository.** They would work while the product is broken, but nobody would notice that it is broken.
3. **Run the product from its own source.** Every commit tests it. This is what happens today.

**Decision.** The release workflow is outside this decision.

1. `.husky/pre-commit` and `.husky/pre-push` MUST run `node packages/cli/src/main.ts verify commit --from-hook` and `verify push --from-hook`, and nothing else.
2. `npm run gate` MUST run `node packages/cli/src/main.ts verify all`.
3. CI MUST run the plans `static`, `unit` and `build` with a binary built from the commit under test, and MUST NOT download a release.
4. A check of this repository MUST enter a plan through `extraVerifySteps` in `harness.config.json`, and MUST NOT be a separate CI step or hook line. `.husky/commit-msg` is the one exception: it checks the commit message, which no plan can see, and not the tree.

**Enforcement.** An archgate rule can enforce all four. It reads the two hook files, the `gate` script in `package.json`, and the `run:` lines of `.github/workflows/ci.yml`. A test already checks the two hook lines, `packages/cli/src/lib/repo-hooks.test.ts:43`.

**Consequences.** Each commit proves that the product works on a real repository. The price is that a broken `verify` blocks every commit, the one that repairs it included. The way out is to run the failing tool directly, find the fault and fix it in the same commit.

**Recommendation: accept.** The rule is cheap, and today only one of the four parts is checked.

### Proposal 2: ADR packs are a product that this repository installs

**Context.** The source of a shipped ADR is in `packages/adr/packs/`, and `.archgate/adrs/` holds a synced copy. The first design was the other way round, and a script collected the ADRs from the repository. Only `AGENTS.md` explains today's direction. Three options exist:

1. **The repository is the source and a script collects the packs.** An ADR that is meant for this repository only can then be shipped by accident.
2. **Keep one copy and link to it.** No drift is possible, but this repository would not test the way in which other projects get the ADRs.
3. **The pack is the source and this repository syncs it.** The repository is its own first user. This is what happens today.

**Decision.**

1. The source of a shipped ADR, of its rule and of its test MUST be in `packages/adr/packs/`.
2. The copies in `.archgate/adrs/` MUST be written by `hancrafted adr sync` and committed. They MUST NOT be edited by hand.
3. An ADR of this repository MUST NOT be in a pack or in the `history` of `packs.json`. It MUST use a domain that no pack uses. HCODE-006 is the one exception.
4. A pack that is not ready MUST carry `"unreleased": true`, and its ADRs MUST NOT be in `history`. To release it, remove the mark and add its ADRs to `history` in the same change.

**Enforcement.** Most of it is enforced already: `adr sync --check` runs in four plans, `harness.config.json:313`, and tests hold the parts about HCODE-006 and `history`, `packages/adr/src/catalog/shipped-packs.test.ts:101` and `packages/adr/src/command/unreleased-pack.test.ts:175`. A new archgate rule can compare the domains of the ADRs in `.archgate/adrs/` with those in `packs.json` and fail an ADR in a pack domain that no pack lists.

**Consequences.** One place to edit, and each change of a pack is tested here first. The price is that each change appears twice in a diff. A wrong entry in `history` makes `adr sync` delete a file in other projects, so the test for it must stay.

**Recommendation: accept.** A mistake here reaches other projects, and prose is the only guard for the direction.

### Proposal 3: When a port belongs to the kernel

**Context.** ARCH-002 says where ports and adapters live, but not when a port enters `kernel` or what an adapter must prove. Its Don't 3 comes close: no port for a single caller that a pure function can serve. The sketch answers both questions. Without the first answer, `kernel` grows with interfaces that one package uses. Without the second, a test with in-memory ports proves nothing about the real ones. Three options exist: leave ARCH-002 as it is, write a second ADR, or add a section to ARCH-002.

**Decision.** ARCH-002 gets a third section, "What enters kernel, and what an adapter proves":

1. An interface that only one package uses MUST stay in that package. It moves to `kernel` when a second package needs it, or when it needs a Node builtin, because only `host` may import one.
2. Every port with more than one adapter MUST have one shared set of tests that runs against each adapter.
3. A request to run a process MUST name its environment. It MUST NOT inherit the environment of the running process without saying so, because `GIT_DIR` and similar variables of a hook would then point a command at the wrong repository.
4. A read of the file system port MUST answer with a value for a missing or unreadable file. A write MAY throw.

**Enforcement.** Types already enforce part 3, `packages/kernel/src/lib/ports.types.ts:29`. An archgate rule can enforce part 1: it lists the exported interfaces of `kernel` and fails one that only one package uses and that `host` does not implement. No interface of today would fail. A review checks part 2. The shared tests check part 4.

**Consequences.** `kernel` stays small, and tests with in-memory ports can be trusted. The price is a move, with changed imports, when a second package needs an interface. Part 4 corrects the sketch, which says that no call of the port throws.

**Recommendation: accept,** as a change to ARCH-002 and not as a new ADR, because it completes the same decision.

### Proposal 4: What a verify run proves

**Context.** `verify` makes several choices about what it checks and what happens when it cannot be sure. The code holds them, and the README of `init` explains some of them to users. The reasons are only in the sketch. A later change could "simplify" one of them and lose what it protects.

**Decision.**

1. A run from a hook MUST check the commit and not the checkout: it runs in a temporary worktree with exactly the committed or staged files. Only lint-staged runs in the checkout before it, because its fixes belong in the commit. A run by hand MUST check the working tree.
2. A run from a hook MUST fail when it cannot trust its result: when the lockfile of the commit differs from the installed packages, or when a tool that the checkout has is missing in the worktree.
3. Coordination between runs MUST NOT fail a correct commit. A system error in the build lock and an error in a heartbeat of the slot pool do not stop the run. A request for CPU slots that finds no lease held MUST start whatever the outside load is: nobody in the pool can free anything for it, so it would wait as long as that load lasts, and a gate that hangs is worse than a slow one.
4. A pass stamp MUST name the commit and the state of the config, and MUST NOT be written when a lockfile on disk differs from the one in the commit.
5. Every plan that runs archgate, except `commit`, MUST run every ADR. Today these are `all`, `push` and `static`. archgate has no flag for that and skips an ADR whose files did not change, so the plans name a base that never resolves. `commit` checks only what is being committed.

**Enforcement.** No archgate rule can enforce this, because it is about behaviour. Tests do: `packages/verify/src/snapshot/hook-push.test.ts`, `packages/verify/src/snapshot/hook-commit.test.ts`, `packages/verify/src/stamp/stamp.test.ts`, `packages/verify/src/schedule/build-lock.test.ts` and `packages/slots/src/pool/grant.test.ts`.

**Consequences.** A green hook means that the commit is green. The price is a temporary worktree for each hook run, and a push that fails until the packages are installed again after a change of the lockfile.

**Recommendation: make it a decision record** of the type `technical-decision` in the domain of `verify`. HDOC-003 asks for an ADR only when a rule can enforce the decision or when it ships.

### Proposal 5: What the architecture leaves out

**Context.** The sketch names abstractions that were considered and left out, and three choices about where something belongs, each with a reason. Code cannot show what is missing on purpose or why something is where it is. An agent that does not know the reason will propose the same abstraction again, which the tenets SA-04 and SA-06 do not prevent.

**Decision.** The following MUST NOT be added while its reason holds:

| Left out | Reason |
| --- | --- |
| A shared git port or package | The domains use different git commands, so a shared interface would be a loose union. Each domain keeps one small file for its own. |
| A port for prompts | Only `init` holds prompts, and `slot init` gets its question from there through `cli`. The tests use the runs without a prompt, so a port for one caller adds nothing. |
| An asynchronous file system port | Every caller is synchronous, and a program with one thread gains nothing. |
| A shared parser for arguments | The commands have different grammars, and `eval` hands arguments on to promptfoo. |
| Dependency injection, plugins or lazy loading of commands | One static binary bundles everything. Reconsider lazy loading when a slow start was measured. |
| A port for logs | `io.out` and `io.err` are enough. |
| A package for `harness.config.json` | `verify` owns the schema, and `init` reads it through `verify/contract`. |
| A second file with the package graph | `zoneGlobs` in `harness.config.json` holds it. |
| The `exec:` provider of promptfoo | It drops the metadata of a row. The embedded scripts keep it. |
| A package or a gate step for `update` | It uses the planner of `init`, and ARCH-003 allows no edge to `init`. A gate must not fail because a newer binary exists on one computer. |
| A lease for a port or another single resource in the pool | Each eval run picks its own free port, so runs share nothing. |
| A process for the packs in `init` | `init` calls a function of `adr/contract`. A run of `adr sync` would be one command in the plan, and `init render` could not list its files. |
| One writer for `init` and `update` | `init` writes through `update` only with `--keep`. One writer would move the hook setup and the line-ending pass into `update` and change every new project. The price is that a project with `--keep` gets its hooks from its own `prepare` script. |
| A direct call from one domain to the command of another | The step runs as a process, so the slot pool counts each lease in one way. |
| A package for test tools | `host` exports the ports in memory for tests. |
| New numbers for existing ADRs | Every project that has the packs would have to retire its old files. |

The following MUST stay where it is while its reason holds:

| Part | Place | Reason |
| --- | --- | --- |
| Mutation | `verify` | It shares lanes, config and the kind of change with the other gates. |
| The slot pool | A package of its own | `verify` and `eval` both use it, and it must stay easy to remove. |
| The pack catalog | `adr`, not `init` | Three readers use it: `init` for a new project, `adr sync` for an upgrade, and this repository for itself. |

**Enforcement.** ARCH-003 stops a new package or edge that is not in its list, and oxlint keeps prompts in one folder. No rule can find the other cases. A review checks them.

**Consequences.** A proposal to add one of these starts from the known reason. The price is a list that must be corrected when a reason no longer holds.

**Recommendation: make it a decision record** of the type `technical-decision` in `docs/decision-records/`, because it concerns all packages. It must be one record and not one for each line.

### Proposal 6: The platforms that hancrafted is released for

**Context.** On 2026-12-12 the operator decided to release for macOS and Windows first, and one day later to add a Linux binary for CI. Today the release has macOS on Apple silicon and Linux x64, and no Windows binary. The code still has branches for Windows, and no record says that any of them ran on Windows. No later decision was found in the audit log. Three options exist:

1. **Release for Windows.** It needs a CI job on Windows, a decision about the slot pool there, and a fix for each fault that the first run finds.
2. **Record that Windows is not supported, and keep the code.** The branches stay unproven, but nothing is lost. This is what happens today, without a record.
3. **Remove the code for Windows.** Less code, but the work is lost if Windows returns.

**Decision,** if the Maintainer chooses option 2:

1. A release MUST contain a binary for macOS on Apple silicon, for people, and one for Linux x64, for CI.
2. A platform MUST NOT be named as supported before a CI job has run the tests on it.
3. The code for Windows MAY stay. The slot pool MUST stay off there, as ARCH-005 §2.1 says.

**Enforcement.** The release workflow holds part 1. No rule can check parts 2 and 3.

**Consequences.** Users know what to expect, and the README of `init` can be corrected. The price is code that nobody tests, until a Windows job exists.

**Recommendation: make it a decision record** of the type `product-decision` in `docs/decision-records/`, with option 2, because it changes nothing and can be undone. The choice itself belongs to the Maintainer, because it replaces an earlier decision.

### Proposal 7: What a skill in this repository must look like

**Context.** SKL-001, SKL-002 and SKL-003 were dropped on 2026-12-14 because `hancrafted/skills` owned the skills. Later the skills moved into this repository, and the three ADRs did not come with them. Part of them is still enforced: the markdown config checks the frontmatter and the sections of each `SKILL.md`. The rest is not:

| Rule of the old ADRs | Today |
| --- | --- |
| `SKILL.md` has at most 500 lines and about 5,000 tokens | The seven skills in `skills/` and the ten principles obey. The largest has about 4,940 tokens. Nothing checks it. |
| The skills that keep files carry the same text about reading them | All four are equal. Nothing checks it. |
| Every reference is linked from `SKILL.md`, and the folder holds only known entries | Every Markdown reference is linked. The entries were not measured. Nothing checks either. |

**Decision.**

1. The frontmatter and the sections of a `SKILL.md` MUST pass the markdown config in `skills/`.
2. A `SKILL.md` MUST have at most 500 lines and 5,000 tokens, counted as characters divided by four. Claude Code keeps only the first 5,000 tokens of a skill after it shortens a conversation, as SKL-001 says.
3. A `SKILL.md` MUST link every reference file, so that an agent reaches each one in one step.
4. A skill that keeps files for later sessions MUST carry the shared text about them word for word.

**Enforcement.** `npm run check:skills` enforces part 1, `scripts/check-skills.sh`. An archgate rule can enforce parts 2 to 4. The old rule files are in git, in the parent of commit `57e49c3c`.

**Consequences.** A skill that grows too long fails the gate, and not silently in a session. The price is that `to-review` and `drive` have little room left. The comments in the markdown config then point to an ADR that exists.

**Recommendation: accept,** as one short ADR. The advice of SKL-002 about good design needs judgement, so it fits better in a skill about writing skills. If the skills ship to other projects as a product, this ADR belongs in a pack and not in the ARCH domain.

### Proposal 8: What the exit codes mean

**Context.** A script or a CI job reads the exit code of every command. The type `ExitCode` allows six numbers and does not say what they mean. ARCH-012 defines them for `update` only. The commands already differ: `init`, `adr` and `update` return 3 when the machine is at fault. `verify` and `eval` return 1 for every unexpected error, `packages/verify/src/command/verify-command.impure.ts:41-48` and `packages/eval/src/index.ts:69-74`, and `slot init` returns 1 when it cannot write its file, `packages/slots/src/command/slot-command.impure.ts:42-45`. `markdown` calls its codes a contract, `packages/markdown/README.md:156`, and knows no 3: `markdown check` returns 2 when it cannot read a file, and `markdown index` returns 1 when it cannot write one. So a failed gate and a broken machine look the same. Three options exist: leave it to each command, write a new ADR, or add the meaning to the contract in ARCH-001.

**Decision.** ARCH-001 §2 gets two more items:

1. An exit code MUST mean the same in every command:

   | Code | Meaning |
   | --- | --- |
   | 0 | The command succeeded. |
   | 1 | The command did its work and the answer is no: a gate failed, a check found something, or a conflict was refused. |
   | 2 | The command cannot start: the arguments or the config are wrong. |
   | 3 | The environment failed: a tool, the disk, the network or git. |
   | 130, 143 | SIGINT or SIGTERM stopped the command. |

2. An error that a command does not expect MUST return 3. An ADR of one command MAY say more exactly what a code means there, as ARCH-012 §2 does.

**Enforcement.** The type `ExitCode` enforces the numbers. No archgate rule can judge the meaning. One test for each command can: a port that throws must give 3.

**Consequences.** CI can tell a failed gate from a broken machine. The price is a small change in `verify`, `eval` and `slot`, a change to the published contract of `markdown`, and a script that compares the code of `verify` with 1 must accept 3 too. A Git hook stops on both.

**Recommendation: accept,** as a change to ARCH-001 and not as a new ADR, because the codes are part of the same contract. The four commands change together with it. The Maintainer can also exempt `markdown`, because other projects may already rely on its codes.

### Proposal 9: Why the slot pool works as it does

**Context.** ARCH-005 holds the rules of the pool and most of their reasons. It has about 11,000 of the 12,000 characters that HADR-001 allows, so the last reasons do not fit well. `packages/slots/docs/product/how-the-slot-pool-works.md` sends its reader to the sketch for them. That link leads nowhere when the sketch retires.

**Decision.** One record keeps the reasons that have no other home:

1. A request that starts MUST get its full size and not only the idle cores. The idle reading covers the last seconds and includes the steps of the same run that just ended. A lease never grows, so a size cut by that reading would stay small.
2. The profile of a user MUST be in the config folder and not in the state folder. The state folder is a cache, and a cleaner may empty it.
3. The lock MUST stay one folder of numbered generations. The version before it broke an old lock with the help of a second lock. When a process crashed while it held the second lock, two waiters could both judge it old and both enter. Risk 1 of ARCH-005 has the measurement.

**Enforcement.** No archgate rule can enforce this. The tests of the pool check the behaviour, `packages/slots/src/mutex/mutex-processes.test.ts` for the lock.

**Consequences.** The product document gets a target that stays. The price is one more document beside ARCH-005. A change to a rule of the pool must look at both.

**Recommendation: make it a decision record** of the type `technical-decision` in `packages/slots/docs/decision-records/`. The reason for a start on an empty pool is in Proposal 4, part 3.

## Before the sketch retires

These places name the sketch and must change when it moves or goes away:

- `AGENTS.md`, the first section: it tells an agent to read the sketch before it adds a package, an edge, a port or a command. ARCH-001 to ARCH-003 answer that question.
- `README.md:3` and `packages/init/README.md:243`.
- `packages/slots/docs/product/how-the-slot-pool-works.md`, the last line: it says that the sketch explains the lock and the reasons for the design. [Proposal 9](#proposal-9-why-the-slot-pool-works-as-it-does) gives it a new target.
- `packages/slots/docs/reports/slot-pool-load-tests.md:242`, the list of sources.
- The References of ARCH-001 to ARCH-006, and the last sentence about exceptions in ARCH-001.
- `.archgate/adrs/ARCH-003-workspace-package-graph.rules.ts:6`: a `spec:` marker points to a heading of the sketch. The rule `pointer-targets` of HCODE-004 fails when that heading is gone.
- `scripts/knowledge-config.test.ts:144`: a test uses the path of the sketch as its example of a document that no rule covers. It needs another example.
- `packages/slots/docs/reports/slot-premise-spike.md` and `docs/reports/subtraction-audit.md`.
- `docs/index.md` and `docs/reports/index.md`: they repeat the description of this report.

The audit log and the list of units in `.audit/` name the sketch too. They are history and can stay as they are.

## How this was checked

- **Completeness.** A script lists every heading of the sketch and every table row, named paragraph, code block and listed item. It fails when one has no row in the table, when a row names something that is not in the sketch, when a gap has no proposal, and when a cited file or line does not exist. Result: 9 headings, 210 statements, 196 rows, 245 citations with a line number, 0 problems.
- **The script itself.** A row removed from the table, a heading added to a copy of the sketch, a gap without a proposal and a line number outside its file each made it fail with the name of the fault.
- **Content.** Each claim was compared with the file that the row cites. The script cannot judge that a file supports a claim.
- **Second pass.** An independent review found rows whose cited place held the rule but not its reason. So every row was compared once more with the question whether the cited place holds the statement and its reason. A row whose reason only the sketch or the audit log has is now a gap.
- **Package borders.** An import of `verify`, planted in the markdown package, made `fallow architecture` fail with "markdown → verify".
- **Not checked.** No program was run on Windows. No eval was run. The reasons for earlier decisions come from the sketch and the audit log, not from the people who took them.
