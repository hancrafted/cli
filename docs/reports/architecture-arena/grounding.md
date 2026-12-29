---
title: Task and facts for the architecture arena
description: The goal, the decisions already made and the facts about the three old repositories that every candidate design started from.
type: report
date: 2026-12-12
---

# Grounding: hancrafted monorepo architecture

## Goal (operator's words, paraphrased)
One CLI, `hancrafted <command> [flags]`, shipped as a single binary (`bun build --compile`, darwin-arm64 first) installed on a fresh Mac. It absorbs three of the operator's repos into one monorepo at ~/Developer/cli with a clean architecture: dependency inversion, low coupling, high cohesion, SOLID. The monorepo dogfoods the CLI (its own hooks/CI run the binary it builds). Commands, at least:
- `hancrafted markdown check|query|audit|assess [--body|--frontmatter]` (from markdown-harness)
- `hancrafted init` (what typescript-ai-harness installs into a target project)
- `hancrafted eval <skill> ...` (the skills repo's promptfoo eval harness, runnable against any repo)
- `hancrafted adr ...` (archgate: ADR packs + checks)
- `hancrafted verify [plan]` — runs a repo's gates AND schedules CPU load across many concurrent agents/subagents on ONE machine, across repos and worktrees.
The operator wants architecture, harness and tooling defined BEFORE more code is migrated, and one root `.archgate` instead of one per package.

## Decisions already made by the operator
- History imported: packages/markdown (markdown-harness), packages/init (typescript-ai-harness, whole repo incl. verify, mutation, assets), packages/eval (skills repo, whole; only evals/harness will remain — skill content stays in hancrafted/skills and is installed by init).
- Toolchain: typescript-ai-harness's: TS 7 (tsgo), oxlint (type-aware) + oxfmt, fallow (zones/boundaries, mutation), knip, vitest, archgate, husky. eslint/prettier/dependency-cruiser go away; their custom rules get ported (to fallow zones, oxlint, or archgate .rules.ts).
- Old repos and npm packages get deprecated and archived after parity.
- Runtime: Node >=24 for dev/tests (TS run by type stripping); Bun only compiles the binary. Spike verified: compiled markdown-harness CLI behaves identically; assets embed only via `import p from './x.json' with { type: 'file' }` (read from /$bunfs). `process.execPath` inside the binary is the binary itself.

## Current code (read it: ~/Developer/cli/packages/*)
### packages/cli (40 lines, written in U0, disposable)
`Command { name, summary, run(argv) => Termination | Promise<Termination> }`, `Termination { stdout, stderr, code }`, a COMMANDS table, `markdown` adapter mapping --body/--frontmatter to Module keys. scripts/parity-markdown.ts proves byte parity with mh 0.0.7.
### packages/markdown (markdown-harness 0.0.7) — closest to target shape
- src/packages/: `foundation` (ONLY package allowed node builtins, only from lib/platform/node-host.impure.ts; config load, tree walk, YAML), `config-contract` (types only), `response-contract` (JSON envelopes), Modules `frontmatter-harness`, `body-structure-harness` (each owns one config key; Modules never import each other), `cli` (hand-rolled argv, composition, `run(argv) -> Termination`), dev-only `conformance`.
- File classifiers: `*.types.ts`, `*.pure.ts` (no builtins, no impure imports), `*.impure.ts`; cross-package imports only via package root files. Runtime deps: marked, yaml. Fully synchronous fs.
- ADRs: ARCH-001 dep admission, 002 conformance suite, 003 testing, 004 folders/files, 005-007 types/pure/impure classifiers, 008 module boundaries, 009-011 conformance runners/spec/contract proofs, 012 module-free contracts, GEN-001 ADR contract, GEN-002 ADR symlink, GEN-003 codebase hygiene.
### packages/init (typescript-ai-harness 0.2.0)
- Flat src/: cli.ts (hand dispatch: installer, `verify <plan>`, `mutation [--gate]`, `render <out>`), plan.ts (answers -> `Action[]`), apply.ts (only executor of the Action union, types.ts:28-41), detect/facts/git, file helpers (json-merge, managed-block, ...), assets (bundle.ts reads assets/core-bundle via import.meta.url; skills-lock.ts), integrations/<id>/{index,template}.ts (pure plan builders returning Action[]; registry of 15: archgate, oxlint, oxfmt, vitest, knip, fallow, mutation, markdown-harness, agent-docs, verify, claude-settings, husky, skills, github-ci, trivy). Spawns npm, npx, git, gh, `npx skills@1.9.1`, and `node .agents/skills/.../drive.ts`.
- src/verify/: pure core (plans, change-kind, load, budget, scheduler, preflight, config, types) + shells (exec-step, git-facts, checkout-facts, lock, test-lock, read-config, command). Plans = phases of steps; step has lane (always|docs|code|slow|build|mutation) and `requires` (script/bin/file); phases sequential, steps Promise.all; docs-only change runs only always+docs lanes. CPU: samples os.cpus idle 200ms -> vitest --maxWorkers=clamp(floor(cores*idle),2,cores-1), testTimeout scaled by 1/idle. Cross-worktree: ONE mkdir lock at <git-common-dir>/harness-locks/test.lock (pid, heartbeat 5s, stale 60s, wait 15min). No cross-repo/cross-agent scheduling.
- src/mutation: runs fallow via process.execPath (breaks in binary).
- fallow zones: verify -> {verify, shared}; mutation -> {verify, shared}; src -> {verify, mutation, shared}; cycles are errors. oxlint caps: complexity 7, 30 lines/fn, 3 params, depth 3, 250 lines/file.
- ADRs (these are also the packs `init` installs into targets — dogfood source): HADR-001..005 (ADR content/layout/body/rules files/symlink), HCODE-001..005 (toolchain, no suppressions, comments, pointer markers, naming), HDEP-001..003 (admission bar, version ranges, dep graph base), HMOD-001..006 (source layout, file classifiers+names, types/pure/impure classifiers, package boundaries), HTEST-001..003 (determinism, shape, lanes).
### packages/eval (skills repo; only evals/harness survives)
- evals/harness/promptfoo/cli.ts: `<skill> [--ref <git ref>] [--regrade] [promptfoo passthrough]`; resolves ref -> SHA, spawns node_modules/.bin/promptfoo eval with a per-skill promptfooconfig.yaml; provider.ts (loaded by promptfoo as .ts) builds a temp workspace via git archive and spawns `claude -p --output-format stream-json` or `copilot -p`; LLM judge = tool-less `claude -p`; OTLP receiver 127.0.0.1:4318; phoenix replay export (OTel libs); writes results/<ts>/report.md, traces.json.
- depcruise rules: harness core may not import adapters; only adapters/, promptfoo/, phoenix/ touch promptfoo/@anthropic-ai/copilot. `*.pure.ts` bans node I/O.
- tools/verify (to be replaced): hard-coded npm-script fan-out, Promise.all, no CPU control.
- ADRs: ARCH-001 dep admission, ARCH-003 testing, GEN-001 ADR contract, GEN-002 symlink, GEN-004 escalated tech debt, GEN-006 comments, GEN-007 naming (no unit suffixes), SKL-001..003 (skill package/design/context — belong to skill content, likely not this repo).

## Overlap to dedupe into ONE root .archgate (47 ADRs today)
dependency admission bar x3, ADR contract x3, Claude-rules symlink x3, testing x3, comments x2, naming x2, types/pure/impure classifiers x2, package/module boundaries x2. Archgate ADRs can scope to file globs.

## External tools the binary must drive (not embed)
git, gh, npm/npx, archgate (standalone binary), promptfoo, claude/copilot CLIs, the target repo's node_modules/.bin tools (oxlint, tsgo, vitest, knip, fallow).
