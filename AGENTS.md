# Agent guide

`CLAUDE.md` is a symlink to this file. Edit `AGENTS.md`.

This repository builds one binary from npm workspaces under `packages/`. Read ARCH-001 to ARCH-003 before you add a package, a dependency edge, a port or a command.

The three visions below are generated from [`docs/vision/`](docs/vision/INDEX.md). To change one, edit its file there and run `npm run gen:agents`.

<!-- visions:start -->

## Product Vision

### Direction

This repository builds an Agentic Factory: Factory Workflows for any kind of task, starting with software, knowledge work and content. The CLI is its universal machine, and one install makes a computer ready to work. The skills are the manuals for operating and tuning that machine. Each repository that uses the factory brings its own Factory Workflows, Job Contracts and content, and this repository is one of them. Agents run on subscriptions first; an API key is a setting per agent. This is the direction: not every part exists yet.

### First-class citizens

Verification, evals and observability are first-class citizens in this factory.

#### PV-01 · Engineer for proof

Before the work starts, decide what would prove the intended outcome, so that an independent agent or person can check it. A green check proves nothing when it tests something else.

Example: the goal is that a user can log in. The proof is a recorded login in the browser, not a passing unit test.

#### PV-02 · Make evals easy to add

Adding an eval must be as simple as adding a unit test to a pure function. An eval case must be easy for a person to review, because evals are how a Workflow Job climbs the Trust Ladder.

#### PV-03 · Observe every run and improve by numbers

Observability, monitoring and tracing are built in, so that we can measure whether a change to code or context really helps: quality first, then tokens and duration.

Example: a shorter AGENTS.md saves tokens but fewer tasks succeed, so it is not an improvement.

### How we decide

#### PV-04 · Automate what pays

A step becomes a command when that costs less to build, run and maintain than an agent that is accurate enough for the Workflow Job. Leases, job states and the enforcement of Quality Gates are always code, because one mistake there damages other Workflow Jobs.

Example: a command would need 10,000 lines of code and 20 minutes per run. An agent needs 2 minutes and reaches pass^5 in its eval, so it passes all five of five runs. The agent does it.

#### PV-05 · Trust is earned on a ladder

We engineer every Workflow Job to need no human review and as little prose as possible. Five layers create trust, from the cheapest to the most expensive:

1. Codebase: a good design makes mistakes hard.
2. Static analysis: types, lints and tests catch mistakes in the code.
3. Verification: evals, commands and LLM judges check whether the result works.
4. Prose: rules and skills guide the agent, and another agent reviews its work.
5. Human review.

The more complex or critical a Workflow Job is, the more layers it needs. It climbs the Trust Ladder when the cheaper layers prove that they catch what a more expensive one caught, and a person then switches that one off. It goes back down when the numbers get worse or the model changes. The idea comes from Lauren Tan.

Example: a new button colour needs only the first three layers. A larger feature adds a review by another agent, and a change to the login still adds a human review.

#### PV-06 · Every feature can be consumed individually

A maintainer can use one feature without setting up everything else: with the CLI, and in some cases without it. What agents share, such as ticket leases, stays in the CLI. A hash shows whether a delivered file can be updated safely.

Example: a project uses only the markdown checks and never sets up evals or Factory Workflows.

#### PV-07 · Decide before the execution starts

New terms, ADRs and decision records that the work needs are settled before the execution starts. The Maintainer approves them together in one round, so that the execution does not have to wait for a person. A decision that only comes up during the work goes into the report and waits for the next round.

Example: a plan for ticket leases brings one new term and one ADR. The Maintainer approves both with the plan, and the agent then works through the night without a question.

## Software Architecture Vision

### Direction

These tenets guide a design where no ADR decides, above all when a new ADR is written. ADRs hold the rules that can be enforced, and no ADR contradicts a tenet. The aim is that every feature can be used, changed and checked on its own, as PV-06 asks.

### First-class citizens

The hexagon, files that archgate can govern, and domain-driven design are first-class citizens in this architecture.

#### SA-01 · Build a hexagon

Decisions are in pure functions at the core, and effects are in a thin shell around it (functional core, imperative shell). The core depends on contracts and never on a concrete tool (dependency inversion), so the parts stay loosely coupled. Together this is the hexagonal architecture that the CLI has today.

Example: a pure function decides whether a lease has expired. The shell reads the lease from GitHub or from a local folder and passes it in. The decision stays the same when the store changes.

#### SA-02 · Organise files so that archgate can govern them

An ADR rule finds its files by a pattern, so a file name says what the file holds: `.pure` for decisions, `.impure` for effects, `.types` for contracts and `.test` for tests. `archgate:developer` is the default agent profile for code, because it reads the ADRs that apply before it writes.

Example: one rule for all `.pure` files forbids reading the clock. It covers every new pure file without a change to the rule.

#### SA-03 · Design by domain

Code, documents and words belong to the domain they serve, not to a technical layer. Each domain has its own model, and domains meet only through contracts. This is domain-driven design.

Example: everything about evals, its glossary included, is in `packages/eval/`, and nothing in there imports the markdown domain.

### How we decide

#### SA-04 · Prefer deep modules

A module does a lot behind a small interface. Whoever uses it learns the interface and never needs to know the inside.

Example: `hancrafted markdown check` is one command. Reading the config, matching the rules and comparing the indexes stay hidden behind it.

#### SA-05 · Run verification regularly

An agent checks its work after every small step and not only at the end, because a mistake is cheap to fix while the change is small.

Example: the quick checks run after each change, and the whole gate runs before the work is handed over.

#### SA-06 · Name the pattern and its price

A spec and its implementation say which known architectural pattern they use, how it works with what is already around it, and what it costs. Where plain code is enough, they say that instead.

Example: "Adapter: GitHub and the local folder share one contract. Price: every new store operation is built twice."

## Information Architecture Vision

### Direction

Information architecture (IA) serves to maintain this repository as a knowledge base that is easy to read, easy to navigate and makes relevant context easy to discover. Names, labels, folder structure and context all work towards that, for agents and people alike. An agent is like a freelancer with amnesia: it is onboarded from zero in every session.

### Tenets

#### IA-01 · Disclose progressively

An agent first sees a short description of what exists, and then opens only what its task needs. Only what every task needs is always loaded: the visions and the list of principles.

Example: AGENTS.md leads to a domain, and the domain's index leads to one document. `hancrafted markdown index` writes these indexes, and `hancrafted markdown check` fails when one is out of date.

#### IA-02 · Keep a single source of truth

Every fact has one home. Other places point to it or are generated from it.

Example: code speaks for itself, so prose comments are forbidden in it. Only markers are allowed, such as a pointer to the decision behind a line.

#### IA-03 · Give each area its own context

The repository is cut into areas, so that a subagent can work in one of them with only the documents of that area.

Example: a subagent that changes the slot pool reads the documents in `packages/slots/` and none about evals.

#### IA-04 · Use descriptive names

Files, folders, interfaces, classes, variables and functions have names that say what they are. A name may be long when that makes it easier to read.

Example: `retryDelayMilliseconds` instead of `delay`.

#### IA-05 · Produce tangible artifacts

An agent delivers its work as something that another agent or a command can check, not as a message in a chat.

Example: an orchestrator writes a handoff document. The markdown command checks it before a subagent reads it.

#### IA-06 · Measure how knowledge is found

A change to names, folders or context is good only when agents find the right document more often or with fewer tokens.

Example: the same questions run before and after a new index format, and the results decide whether it stays.

#### IA-07 · Speak the ubiquitous language

Every agent reads the GLOSSARY.md of the area it works in, and uses exactly those words in documents, code and conversation. A term has two words when one word alone would block an everyday word.

A new term is approved before the execution starts (PV-07). During the execution an agent invents no word: it describes a missing concept in plain words and proposes a term in its report.

Example: the glossary says "Quality Gate", so "gate" stays free for `npm run gate`.

#### IA-08 · Follow the Open Knowledge Format

Markdown files follow the conventions of Google's Open Knowledge Format (OKF) where possible. A deviation is a decision and is written down.

Example: our index files carry a title and a description of their own, although OKF does not allow that below the root.

<!-- visions:end -->

## Which level wins

A higher level beats a lower one:

1. The product vision.
2. The software architecture and information architecture visions.
3. Product documents.
4. Decision records and ADRs.
5. Code.

When two levels contradict each other, follow the higher one for your own change, report the conflict with the ID of the tenet, and leave the rest to the Maintainer.

A document can name a deviation as a deviation and give its reason. Follow such a deviation and do not report it. An ADR that merely contradicts a tenet is not one: report it.

## Find what governs your task

Open the index of the matching domain, then the index of the kind you need, then the one document: `product/` holds today, `decision-records/` says why, `reports/` what was measured on a date. Where a domain has no document yet, its index names the code and the ADRs.

<!-- domains:start -->

- [ADR domain](packages/adr/docs/index.md) - The `hancrafted adr` command and the ADR packs that it installs and checks. Open it before you change a pack, the sync or the check.
- [Eval domain](packages/eval/docs/index.md) - The `hancrafted eval` command, which runs the evals of a skill. Open it before you change the runner, an adapter or a grader contract, or when a run gives no result.
- [Init domain](packages/init/docs/index.md) - The `hancrafted init` and `hancrafted update` commands, which set up a project and keep it current. Open it before you change what they write, or when one of them reports a conflict.
- [Markdown domain](packages/markdown/docs/index.md) - The `hancrafted markdown` command, which checks markdown files against one config and writes their indexes. Open it before you change what the command does, its config language or its answers.
- [Slot pool domain](packages/slots/docs/index.md) - The CPU budget that all `hancrafted` processes on one machine share. Open it to use or change the pool, when a push fails after a green gate, or to see what the pool gains and costs.
- [Verify domain](packages/verify/docs/index.md) - The `hancrafted verify` command, which runs the gate and the git hooks. Open it before you change a plan, a step or a hook, or when one behaves in a way you did not expect.
- [Documents about the whole repository](docs/index.md) - What concerns more than one domain of this repository. Open it when no single domain holds the answer.
- [All ADRs](.archgate/index.md) - The rules for architecture, code, tests, dependencies, documents, evals and `hancrafted update`, one line for each ADR. Open it before you design a change or write a new ADR.

<!-- domains:end -->

Before you write a document, run `hancrafted markdown query <path>` for its required fields; `"governance": "invisible"` means that no rule covers the path. After you add, move or describe one, run `hancrafted markdown index`, then `npm run gen:agents`. A new folder needs entries in `markdown-harness.config.yaml`, and a new domain also in `docsGlobs`. In this repository, run every `hancrafted` command as `node packages/cli/src/main.ts`, because an installed release can be older than the config and refuse it. HDOC-001 to HDOC-005 hold the conventions.

## Delegate work

Of this file, only the visions and the list of principles are sure to reach a subagent, and only if the session started in the root of a trusted checkout and Node runs TypeScript. Antigravity's `browser` and `image-generator` never receive them. Where they may be missing, name this file in the task too. Whoever delegates, or the ticket, names every other document and skill it needs. A handover is always a document, never only a message.

## Principles

**Raise the floor on trust.** Anyone who accepts a result should know what they can rely on, regardless of who did the work. Participants can choose how to meet an obligation. They cannot waive it.

**Invariants** state what a mechanical check can establish. **Behaviour** states how participants must exercise judgment. Both are obligations. If the evidence falls short, say what remains unverified. Do not accept the result until it meets the standard. Where judgment is necessary, verify who made the decision, which criteria they used, and what evidence they considered. A record of the decision cannot replace that judgment.

Each principle is a skill. Apply it when its description matches the task. If the host harness cannot load it, read `skills/principles/<name>/SKILL.md`.

<!-- principles:start -->

- `principle-backwards-reasoning` - Use when creating or reviewing a plan, translating an outcome into prerequisites, sequencing work, or identifying opportunities for parallel execution. Check whether every planned task contributes to the outcome and whether all tasks together would achieve it. Revisit apparent dependencies when independent work is waiting. Plan backwards from success and execute forwards as prerequisites become available.
- `principle-design-by-contract` - Use when agreeing on what a research brief must establish, setting editorial review criteria, designing an interface, API or schema, or deciding how to verify a handoff. Apply when replacing a participant, diagnosing incompatible results, reconciling conflicting definitions or assessing how a contract change affects existing consumers.
- `principle-encode-lessons-in-structure` - Use when a mistake recurs, a serious failure or near miss reveals a preventable risk, or a proposed fix relies on another reminder. Apply when deciding whether to reuse a successful method, automate repeated work or spare future participants a costly investigation.
- `principle-identify-seams` - Use when choosing where to divide responsibilities, comparing possible handoffs, or revisiting a split that forces participants to coordinate internal changes. Look for shared mutable state, duplicated knowledge, and contracts as complex as the work itself. Choose what belongs together and what each side must know before specifying the contract.
- `principle-independent-verification` - Use when assigning a reviewer, deciding who can accept a plan, deliverable or verification method, or assessing whether a producer's own checks are sufficient for acceptance. Apply when a second opinion may repeat the original assumptions or when deciding whether an existing mechanical check can establish a claim without another reviewer.
- `principle-make-work-recoverable` - Use when planning work that can stop after a change takes effect, handing off unfinished work, resuming after context loss or deciding whether to retry, reverse or abandon a partially completed operation.
- `principle-problem-decomposition` - Use when deciding how large a task should be, preparing work for delegation, or deciding whether to split or combine tasks. Look for work that requires too much context, continuous coordination, or a later task to verify its result. Compare the cost of correcting a failed task with the cost of additional handoffs and duplicated work.
- `principle-shift-left` - Use when defining acceptance tests, investigating feasibility, or deciding whether to proceed with an unverified assumption. Check external dependencies and required decisions before work relies on them. When a missing fact could invalidate the approach, choose a small spike, research task, or prototype that could change the decision. Distinguish uncertainty you can resolve independently from residual risk that requires someone else's authority.
- `principle-traceability-by-design` - Use when deciding what evidence must survive a handoff, preparing a result for independent review, or tracing a disputed outcome to its source. Apply when an input, assumption or decision changes and you need to identify which downstream results require reassessment.
- `principle-verification-by-design` - Use when designing evidence for a claim, choosing a verifier, assessing test coverage, or deciding whether to accept a result. Check that the verifier detects a plausible failure for the expected reason and accepts alternative ways to meet the promise. Distinguish evidence of the outcome from evidence that a step ran.

<!-- principles:end -->

## Playbooks

A playbook is a skill that says how to run a procedure of this repository, and its text is in `skills/playbook/<name>/SKILL.md`. When only the Maintainer starts one, name it to the Maintainer and do not run its steps yourself.

<!-- playbooks:start -->

- `playbook-release` - Releases a new version of the hancrafted CLI, from the version number and the tag to the published binaries. Only the Maintainer starts it, because a pushed tag and a published release cannot be undone. Use when the Maintainer calls this playbook by name.

<!-- playbooks:end -->

## Decisions

The repository has two kinds of decision record. Check the frontmatter `type` value to tell them apart.

- An ADR has `type: adr` and lives in [`.archgate/adrs/`](.archgate/adrs/). An ADR constrains how the code is built. `npx archgate check` enforces the ADRs that have a `.rules.ts` file. After you add, rename or describe one, run `npm run gen:agents`, which writes the list in [`.archgate/index.md`](.archgate/index.md).
- A decision record has `type: product-decision` or `type: technical-decision` and lives in the `decision-records/` folder of its domain. It says why something was decided, and no rule enforces it. A citation such as design-ADR 0012 means the record of the markdown domain whose file name starts with that number.

The `EVL`, `HADR`, `HCODE`, `HDEP`, `HDOC`, `HMOD` and `HTEST` ADRs in `.archgate/adrs/` are synced copies of `packages/adr/packs/`. Do not edit them there: edit the pack, run `node packages/cli/src/main.ts adr sync`, and commit the result. `adr sync --check` in the gate fails a hand edit. This repository tracks the pack sources, so `hancrafted update` leaves these files, their `.claude/rules` links and the pack domains in `.archgate/config.json` to `adr sync`. The `HDOC` pack is `unreleased` in `packs.json`: the binary does not carry it, so only this repository, run from its own source, can name it in `adrPacks`. Repository decisions use the `ARCH` and `MD` domains. Create or edit an ADR with the `archgate:adr-author` skill.

Every ADR with `paths:` has a symlink in `.claude/rules/`, so Claude Code loads the ADR when you read a file it governs.

## Skills

The source of every skill is `skills/<name>/`, and the principles and playbooks have a folder of their own there. `.agents/skills/` and `.claude/skills/` hold only relative symlinks to those folders, so edit the source. After a change to the name or description of a principle or playbook, run `npm run gen:agents`. The eval suites are in `evals/skills/<name>/`: run one from the repository root with `hancrafted eval <name>`. Read [`evals/README.md`](evals/README.md) first.

`packages/eval/skills/` holds only `hancrafted-setup`, the skill the harness tests install.

## Gate

`npm run gate` runs the whole gate: tsc, oxlint, oxfmt, fallow, knip, archgate, the document checks (`check:docs`), vitest, the binary build and the markdown parity check.

Any check can pass over nothing. Before you trust a check that passed, break what it guards and watch it fail.

`harness.config.json` holds the values the ADR rules read: the source globs, the package glob, the zones and their allowed edges, and any exemption. An exemption names the unit that removes it in `adrExemptionUnits`, and that unit must be open in `.audit/hancrafted-monorepo.todo.md` (HCODE-006). The audit log `.audit/hancrafted-monorepo.tsv` records why.

`.fallowrc.json` is generated from `zoneGlobs` and `packageGlob`: change the zones in `harness.config.json`, run `npm run gen:fallowrc`, and the gate fails a hand edit. A narrower zone is listed before a broader one, since fallow takes the first zone that matches.

## Evals

Run live evals, the judge included, on GitHub Copilot by default. Run them on Claude only when the user asks for it: Claude has a weekly and a 5-hour usage limit. Offline checks and stand-in CLIs run anywhere.

`npm run check:visions-live -- <host harness>...` asks a host harness for the last tenet, three times. `--check subagent` asks a subagent for the last tenet of each vision and for a principle, and `--check document` asks for a fact that only one document of the last commit holds, so commit first. Run the first two after a change to the visions, the principles or the start hooks, and the third after a change to an index. They use paid requests, and the same rule about Claude applies.

## Words

Two things are called a harness. Always say which one you mean.

- The markdown command, `hancrafted markdown`, was published as `markdown-harness`.
- A host harness is the agent CLI that runs you, such as Claude Code or Codex.

[`GLOSSARY-MAP.md`](GLOSSARY-MAP.md) lists the glossaries; use the words of the shared one and of your area's. IA-07 says how a new term is approved, and it overrules any skill that says otherwise.

## Reporting back

Answer in notes, not prose. Keep nouns, numbers and paths, and drop filler. For example, write `gate green; 3 files changed; HCODE-003 on render.pure.ts`. Documents, commit messages and issue bodies stay in full sentences.

## Commits

Write a commit message with the [`commit`](.agents/skills/commit/SKILL.md) skill. The `.husky/commit-msg` hook runs the skill's gate, which requires a Conventional Commits header, a Keep a Changelog body and a `Source:` trailer.

`Source:` is the only trailer an agent writes: no `Co-authored-by` line and no "Generated with" line, whatever agent writes it. The history is published as is.
