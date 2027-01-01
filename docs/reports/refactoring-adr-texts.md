---
title: Proposed ADR texts of the refactoring
description: The new and changed ADR sentences that the refactoring of ticket 98 needs, the decisions behind them, and the approved cases that change. Open it before you approve the texts or start a Story.
type: report
date: 2027-01-01
---

# Proposed ADR texts of the refactoring

These texts belong to the refactoring that [ticket 98](https://github.com/hancrafted/cli/issues/98) plans. The Maintainer approved them on 1 January 2027. They contain the answers to the two reviews on [pull request 127](https://github.com/hancrafted/cli/pull/127). The ADRs state these texts now. Where this report and an ADR differ, the ADR holds.

One approval covers this file and the gap tests. After it, all ADR files change in one pull request into the integration branch, before the first Story (Decided: Q23). So every Story is judged by the rules that it works towards:

- Each ADR that describes something that does not exist yet MUST say so under "Compliance and Enforcement", with the Story that builds it.
- Each rule that the code still breaks MUST list the places. For an ARCH rule, the list stands in the rule itself. For a rule of oxlint, it stands as an override in `.oxlintrc.json`.
- A shipped archgate rule goes to every project, so it cannot list places of this one. It changes in the Story that makes this repository pass it, and its ADR names that Story. This holds for HADR-004 adr-rules-files itself, HDEP-002 version-ranges and HCODE-002 no-suppression-directives.
- A check of today stays until the Story brings the new one. No check MAY be missing in between.
- Each Story MUST remove its own entries. Every list MUST be empty before the integration branch reaches `main`.

How to read the texts:

- **Decided** means that the text writes out an answer that the Maintainer already gave. The bracket names it.
- **Proposed** marked a point that nobody had asked about. The Maintainer has answered all of them. Section 7 lists the answers.
- An entry in section 3 **adds to** the named section or corrects it. Every sentence of today stays unless the entry contradicts it or says "deleted".
- A Story writes the missing sections of a new ADR (Context, Do's and Don'ts, Consequences, References), its anchors and its rule markers. It MUST NOT add a demand that is not here. It stops and asks when it needs one.
- A Story that turns an approved case red which neither section 8 nor ["Expected approvals"](acceptance-suites.md) names stops too.

## 1. New ADRs

### ARCH-017 package-structure

Pattern: one uniform module layout. Price: a small package has the same folders as a large one, once it has something to put in them.

1. Every package and every folder directly in `tooling/` MUST use only the entries of this table. (Proposed)

   | Entry | Condition |
   | --- | --- |
   | `src/` | always |
   | `package.json` | the folder is a workspace package |
   | `acceptance/` | always, except for a package that holds only types |
   | `docs/`, `GLOSSARY.md` | a domain, or a tooling folder with documents of its own |
   | `assets/`, `skills/`, `packs/` | the binary carries these files |
   | `README.md`, `LICENSE`, dotfiles of git and of a scanner | where needed |

2. `fixtures/` MUST NOT stay: its cases move into `acceptance/`, and other test data stands beside its test in `src/`. The folder `evals/` in the package `eval` moves into `src/`, except the suites. (Proposed)
3. The files directly in `src/` MUST be entry points: `index.ts`, and where needed `contract.ts` for other domains, `testing.ts` for tests of other packages, and `main.ts` for the binary. A generated file MAY stand there. In a tooling folder, each script is an entry point.
4. A package with a command MUST hold it in `src/command/`: one file for the arguments, one for the command, and one folder for each subcommand that has more than one file.
5. A package MUST NOT contain another package. (Decided in the round: the inner packages of `markdown` become plain folders)
6. Test support MUST be in `acceptance/support/` or in a file `<name>.testing.ts` beside its subject. (Proposed)
7. A rule MUST list each folder that breaks 1 to 6. An exception MUST name what removes it.

### ARCH-018 acceptance-suites

Pattern: executable specification from the outside. Price: a changed answer needs an approval, also when the change is right.

1. An Acceptance suite MUST test a package or a tool only through what its user can reach: arguments, files, input and output, exit code. Ports are tested through the public functions of `host`.
2. A case MUST be a folder in `acceptance/cases/`, with `case.yaml` and, where needed, `input/`, `output/`, `stdin.txt`, `stdout.txt` and `stderr.txt`. What a folder cannot show, such as a signal, MUST be a test in code.
3. A case MUST state the exact exit code, the exact files and the exact names in a message. `{{any}}` MAY stand for wording that is free.
4. An approved case MUST NOT be changed or deleted without an entry in the approval list that links the approval. The list stands beside the check that reads it. New cases need no entry.
5. A gap test MUST be marked with `it.fails` and MUST fail for the reason that its title names. When the test itself crashes, runs into its time limit or cannot prepare its input, that MUST NOT count as an open gap: it fails the suite. (One exception for now: the cases of `evals` stop at the unknown command until the first Story renames it, see section 10.) All gap tests of one block close together, so a group MUST belong to one Story. The change that closes them MUST remove the mark and nothing else.
6. A unit test MAY be deleted only when it runs a whole command and an Acceptance case fails on the same planted fault. (Decided: Q3)
7. A suite MUST import only `tooling/acceptance/`, its own `support/`, the entry points of its package, the types of `kernel` and the entry points of `host`. The suite of `slots` MAY also use its own public adapters.

### ARCH-019 one-config

Pattern: one typed configuration, handed to each command. Price: every command depends on one more package, `config`.

1. `hancrafted.config.yaml` MUST be the only config file that a person edits for hancrafted. The user file with the slot profile has the same name and only the section `slots`. (Decided: Q7)
2. The package `config` MUST find, read, check and resolve it. Each domain MUST own the schema and the defaults of its section, and MUST export both. `cli` MUST connect them, and MUST hand each command its resolved section. A command that needs a value of another section, such as `verify` the chosen integrations, MUST get exactly that value by name, and never the whole section. (Decided: Q10)
3. An unknown key, a wrong type and broken YAML MUST stop the run before its first effect, as an invalid call, with one line `<file>:<line>:` and the key. The default exit codes apply then. A key MUST enter the schema in the change that makes it work.
4. Three answers MUST NOT depend on the project config: `version`, `--help`, and a hook of an agent harness, which stays silent and ends with 0. A broken user config MUST be named and ignored. (Proposed for the hook, as an approved case shows today)
5. Every command MUST accept `--root` and `--config`. Only `markdown query` MUST refuse `--root`, because it reads no documents, as an approved case shows. A config named by `--config` MUST be used alone, with its `extends`, and that run MUST NOT write a pass stamp. (Decided: Q9)
6. A shipped default MUST be a value of the same schema as a project's value. No code MAY treat a shipped plan, step, profile or field name differently from one of the project.
7. `verify.gitHooks` MUST name the plan of each hook. Every integration that the project chose and that has a check MUST have a step in the plan that `pre-push` names, also when the project defined that plan. Without a `pre-push` hook, this holds for the plan `push`. Otherwise the config MUST be refused, with a message that names the integration first and then the plan. (Decided: Q11, Q26)
8. A hook MUST run the plan that the map names. The hook file MUST NOT change with the map: it calls `verify commit --from-hook` or `verify push --from-hook` as today, and with `--from-hook` `verify` looks up the plan. The plan of `pre-push` writes and reads the pass stamp, whatever its name is.
9. A parent config MUST be resolved once for each run, also when several configs extend it.

### ARCH-020 nested-config

Pattern: discover, then resolve. Price: a nested config without `extends` has no rule from the root, which is easy to miss, so `markdown audit` lists such folders.

1. **Discover.** The nearest config above a file governs it, alone. The topmost config is the root. `nested.folders` and `nested.excludeFolders` of the root say where nested configs count. A config that git ignores or that is excluded MUST NOT be read. (Decided: F3)
2. **Resolve.** A config without `extends` MUST inherit no nestable key. With it, the nearest single value wins, maps merge by key, `rules` are joined with the nearest first, and other lists are replaced. (Decided: F2, F3)
3. An inherited path MUST keep its meaning from the file that declares it, and MUST reach only files inside the folder of the nested config.
4. Only `markdown.frontmatter`, `markdown.bodyStructure`, `markdown.indexes`, `evals.suiteFolders` and `evals.sharedFolder` are open by default. The root MAY also open `markdown.fieldRoles` and `verify.testBudgetMilliseconds`. No other key MAY be opened. A nested config that sets a closed key MUST be refused. (Decided: Q8. `adr.exemptions` does not exist any more, see HADR-004 adr-rules-files: Q24, Q25)
5. All configs MUST be resolved before the first file is checked. A cycle, a missing parent and a parent that is a URL MUST be refused.
6. A git hook checks a commit in a temporary worktree. There, a parent inside the repository MUST come from that commit, and a parent outside it MUST be resolved from the checkout.

### ARCH-021 path-patterns

Pattern: one matcher for one syntax. Price: hancrafted does not use the matcher of Node, which ignores case in some patterns.

1. Paths in the config MUST use `*` inside one name and `**` for any number of folders, in every key. Case MUST count. A wildcard MUST NOT match a dot folder. One matcher in `config` MUST serve every command. (Decided: F1)
2. When several entries of `indexes.folders` match a folder, the nearest config wins, then an exact path beats a pattern. Two patterns with different settings for one folder MUST be refused.
3. A pattern MUST skip a folder without the index file. At an exact path, `markdown index` creates the file and `markdown check` fails without it. (Decided, except the creation: Proposed)

### ARCH-022 agent-permissions

Pattern: least privilege. Price: an agent that needs one more variable stops until somebody names it.

1. A process that runs an agent or a judge MUST get only the variables that its suite names, and those that its agent harness needs to start. A missing one MUST stop the run and be named.
2. An agent MUST get no general right to a shell unless its case names one. A shell counts as limited when permission rules name the allowed commands, or when a sandbox keeps every write inside the workspace. A bare permission for `bash` is not a limit.
3. A run whose agent harness cannot limit the shell MUST be refused as `invalidCall` before the agent starts. Only `safety.allowUnlimitedShell` in the config MAY permit it, by the name of the agent harness. There is no option on the command line. The record of the run MUST name the permission. (Decided: Q27)
4. The layers in `safety` MUST be on in a new project. An agent MUST NOT be able to edit the config, a nested config or a hook while `safety.protectConfig` is on. An agent MUST NOT be able to change a key of `safety` at all, also when that layer is off.

### ARCH-023 run-records

Pattern: audit log on the machine. Price: records of two machines come together only by an export.

1. Every command that checks, changes or evaluates MUST write one record for each time that a person or a tool starts it: `verify`, `init`, `update`, `evals`, `adr check`, `adr sync`, `markdown check` and `markdown index`. A question writes none: `markdown query`, `markdown assess`, `markdown audit`, `adr packs list`, `init render`, `slot`, `version`, `--help` and every run with `--dry-run`. A run with `--check` writes one, because it judges. `eject` and `evals export` write one too. The steps of a plan stand in the record of `verify` and get none of their own. (Decided: Q29)
2. A record MUST hold the version, the command, the outcome, the duration and the safety layers that were off, and for an eval the tokens or `not available`. It MUST NOT hold a prompt, a reply, a variable's value or a path outside the repository.
3. The start of the record MUST be written before the first effect. When that fails, the run MUST end as `environmentFailed`, with nothing changed. (Decided: Q28)
4. When the end of the record cannot be written after the work, the run MUST end as `environmentFailed`, and MUST say what changed and whether it is safe to run it again. The started record stays. A run that already ended as `answeredNo` or `invalidCall` MUST keep that outcome and name both problems. (Decided: Q28)
5. Records MUST stay in `runs.folder`. The command that writes the first record MUST put a `.gitignore` with `*` into that folder, so the `.gitignore` of the project stays as it is. A hook that works in a temporary worktree MUST write its record into the checkout that started it.
6. The newest `runs.keep` records stay, 1000 by default. One command MUST export them. Its Story proposes the name together with its cases. Nothing MAY send a record anywhere by itself. (Decided: Q16, Q29)
7. A record is no change of the project: a run that promises to change nothing MAY still write one.

A folder that cannot be written needs a `runs.folder` in another place. PV-09 ship-a-default does not make recording optional.

### ARCH-024 ejected-parts

Pattern: copy with a recorded origin. Price: an edited copy gets no automatic update.

1. `hancrafted eject <part> <folder>` MUST copy the sources of a part, add its npm packages and its script to `package.json`, and create a first config and an example suite when there are none. (Decided in the session: own command, copy, hash)
2. The ejected part MUST run without hancrafted installed, and MUST bring an offline check of its graders.
3. `ejected.json` beside the copy MUST hold the version and one hash for each file.
4. A second run MUST replace untouched files. When one file was edited, it MUST write nothing and name the file. `--check` MUST write nothing.
5. A domain MUST describe its part as data. `eject` MUST NOT know a domain, and `cli` MUST connect them.

## 2. New decision record: where state lives

`docs/decision-records/0004-where-state-lives.md`, type `technical-decision`. (Proposed)

| State | Place | Who can read it | Trade-off between machines |
| --- | --- | --- | --- |
| CPU slots | the user's state folder | all runs of one user on one machine | none, a CPU is never shared across machines |
| Pass stamp | the git folder of the checkout | this checkout | none; another machine checks again |
| Setup manifest | the repository, committed | everybody with the repository | git: consistent per commit, and stale until a pull |
| Run records | `.hancrafted/runs/`, ignored by git | this checkout | none; an export is a copy |
| Recorded prompts and replies | the machine that made them | the person at that machine | never shared (PV-03 observe-every-run) |
| Job state | the ticket or the pull request | everybody with access to the tracker | during a partition the work waits: consistency before availability. Otherwise a fresh read before each write: consistency before latency |

## 3. Changed ADRs

Grouped by the gap test or the topic that ends the difference.

### Exit codes (`exit-codes`)

**ARCH-001 one-binary-one-command-contract**
- §2.1: Every command package MUST export one factory from `src/index.ts`. The exception for `markdown` is deleted, also under Exceptions.
- §2.2 adds: A command MUST return the name of an outcome and MUST NOT return or set a number: `succeeded`, `helpShown`, `answeredNo`, `invalidCall`, `environmentFailed`, `interrupted`, `terminated`.
- New §4: Only `cli` MUST turn an outcome into a number, with the map `exitCodes` of the config. The defaults are 0, 0, 1, 2, 3, 130 and 143. Only `succeeded` and `helpShown` MAY be 0. An error that nobody caught MUST be `environmentFailed`. An error message MUST go to stderr and name what the reader can do.

**ARCH-012 update-apply-order-and-exit-codes** (the title loses "and exit codes")
- §2, the numbers are replaced: The table MUST name outcomes, not numbers: in sync or applied is `succeeded`; drift, a refused conflict or a dirty tree is `answeredNo`; a wrong call, an unreadable choice or an unknown manifest is `invalidCall`; npm, git or the disk is `environmentFailed`. `init --check` MUST follow the same table.
- §1.6: update MUST run `prepare` only when the script equals the shipped pattern.
- New §1.10: when the tree cannot be put back, the run MUST end as `environmentFailed` and name each file that is not restored.

### Verify (`verify-proves`, `own-defaults`)

**ARCH-014 this-repository-gates-itself**
- §2.1: `verify.steps` replaces `extraVerifySteps`. A CI workflow names its plan itself; only the hooks take theirs from `verify.gitHooks`. (Decided: Q26)
- §2.3: A workflow MUST NOT run a check that is in no plan. It MAY repeat a step on another platform.

**HTEST-003 test-lanes**
- §1.1, only the first words change: `*.test.ts` runs in every plan that runs tests.
- §1.2 adds: the full slow lane MAY run in CI for each pull request instead of nightly.
- §1.4: approved Acceptance cases follow the lane; the sentence "The lane is optional" stays.
- §2.2 adds: A CI plan has no other runs beside it, so its scale MUST be 1. (Proposed)
- New §2.5: a missing report, and a test that ran and has no duration, MUST fail in a CI plan. A local plan warns.

**Decision record `verify` 0001-what-a-verify-run-proves**
- A push MUST run a check for every integration that the project chose. A missing tool MUST fail and name the integration. (Decided: Q11)
- A stamp MUST count only when every required check ran. A skipped check MUST NOT be reported as passed.
- A stamp MUST cover what decided the answer: the commit, the resolved config with every parent, the resolved plan, the dependency inputs and the version of hancrafted. When one of them differs or cannot be read, the checks MUST run again.
- A renamed file MUST be judged by its old and its new path.
- `verify mutation` stays green when fallow itself fails, and says so.
- A chosen integration whose tool is missing is an answer of the gate: `answeredNo`, also when a person runs `verify push`. (Proposed)
- When `mutation` is chosen and fallow is not installed, the push MUST fail. `verify mutation` by hand stays green. (Proposed)
- The type check is the integration `typecheck`, which a project chooses like any other. A project that chose only the markdown checks MUST be able to push TypeScript files without tsc (PV-06 consume-individually). `typecheck` adds only the check to the gate. TypeScript and `tsconfig.json` still come with every integration that needs npm packages, as today.
- A check of an integration that the project did not choose still runs when its tool is there, and is skipped when not, as today.
- A plan checks the checkout first only with `preflight: true`, as `all`, `commit` and `push` do. It demands installed hooks only when the project chose `husky` or sets `verify.gitHooks`.
- `evals` and `trivy` have no check before a push. (Proposed)

### Setup and update (`setup-owns-what-it-wrote`, `no-old-releases`, `one-integration`)

**ARCH-006 update-manifest**
- §2.1 adds: A `tool` or `seed` part that was planned and then skipped MUST NOT be recorded. The rules for union parts, for `kept` records and for keeping an old record stay.
- New §2.5: A manifest with an unknown schema MUST be refused, with nothing written. The answer MUST name a fresh setup, and MUST ask to set aside only `.hancrafted/manifest.json`. The run records beside it stay.

**ARCH-008 update-ownership-policies-and-decision-table**
- §2.1, new first row: a `kept` part that equals the shipped text is `none` and stays `kept`; with `--force=<path>` its record becomes `tool`.

**ARCH-009 what-force-and-keep-take**
- §1.2 adds: this includes a kept part that already matches.
- §2.1, only the key names change: the setup choices are `init.integrations`, `init.lintRules` and `verify.gitHooks`.

**ARCH-010 update-installed-state**
- §2.3: only the lock version that the supported installer writes is read. Another version MUST be refused.
- §2.4: a folder that becomes empty by a prune MUST be removed.

**ARCH-013 update-adopt**
- §2.3 is deleted, because it only refers to ARCH-011 update-on-older-repos. Every other sentence in ARCH-006, ARCH-012 and ARCH-013 that names ARCH-007 or ARCH-011, or a base from the git history, is deleted too.

**New sentence in ARCH-012, §1:** Recovery MUST touch only paths that the run wrote. A path that changed since then MUST be left and named.

### Shipped ADRs (`adr-sync-safety`, `adr-check-answers`)

**ARCH-015 packs-are-the-source-of-shipped-adrs**
- §2.2: the exception for HCODE-006 is deleted. Its rule moves to a domain of this repository, and its general part stays in the pack.
- New §4: `adr sync` MUST read every input before it writes. An unreadable input MUST stop it. It MUST replace an edited shipped ADR and name each one. (Decided: Q15)

**HADR-001 adr-content**
- §2.2: a value that differs between projects MUST live in the config of the tool that enforces the ADR, such as `.oxlintrc.json`. An archgate rule brings its own values. (Decided: Q24)

**HADR-003 adr-body-shape**
- §1.1 adds: in this order, once each.
- §2.1 adds: a table or a list below an item is allowed. The anchor MUST carry a title.

**HADR-004 adr-rules-files**
- §4.2: an archgate rule MUST NOT read a setting. It MUST enforce a part of its ADR alone and bring its own values. Reason: two rules cannot share code, so 10 rules carry a copy of the same config reader today. A rule MAY read a config file as the thing that it checks. (Decided: Q24)
- New §7, how to choose the tool of a check. The first one that fits MUST be used: (Decided: Q25)
  1. a tool that the project already runs for this kind of work: oxlint for code, `hancrafted markdown check` for documents, fallow for imports;
  2. an archgate rule, when the rule can stand alone or when no comment in the code may switch it off;
  3. own code, only for a good reason and with the explicit approval of the Maintainer. The ADR or the tool MUST link the approval.
- The rules for code become one plugin for oxlint, which ships with the packs. This repository already runs three such plugins, and a trial with oxlint 1.96.0 worked with shared code and with overrides for each folder. Price: oxlint calls its JavaScript plugins an alpha feature, and a project needs oxlint for these rules.

  | ADR | Tool |
  | --- | --- |
  | HCODE-003 comments, HCODE-004 pointer-markers, HCODE-005 naming | plugin for oxlint |
  | HMOD-001 source-layout, HMOD-002 file-classifiers-and-names, HMOD-003 types-classifier, HMOD-004 pure-classifier | plugin for oxlint |
  | HTEST-001 test-determinism, HTEST-002 test-shape | plugin for oxlint |
  | HDOC-001 document-folders | `hancrafted markdown check` |
  | HDEP-002 version-ranges | archgate, for every `package.json` that git tracks |
  | HCODE-002 no-suppression-directives | archgate, because a comment could switch it off in oxlint |
  | HCODE-006 escalated-tech-debt | archgate, only in this repository |

- Two limits are not tried yet. HTEST-002 test-shape compares a test with its slow sibling, so its rule needs a second file. HCODE-003 comments covers CSS today, and oxlint does not read CSS. When a Story cannot keep one of them, it MUST stop and ask.

**HADR-006 adr-rule-markers**
- §1.2: a declared rule is a key of the exported rule set. Any other quoted text in the file MUST NOT count.

### CPU slots (`slot-minimum`, `own-defaults`)

**ARCH-005 machine-wide-slot-pool**
- §1.1: rules of the pool, its profiles and its settings MUST be in `slots`; `cli` only connects them. `slots` MAY export the schema and the defaults of its section too.
- §2.1: `slots.enabled` of the project config replaces `slots`.
- §2.3: the profile MUST come from the user's `hancrafted.config.yaml`. A project config that names one MUST be refused.
- §4.1 adds: a minimum above the capacity MUST become the capacity, and the run MUST say so with both numbers. (Decided: Q14)
- Do's and Don'ts: Don't 4 gets the same exception.
- §2.3 adds: a broken user config MUST be named and ignored, because it must not fail the run of a project. `slot init` MUST refuse to write into it. (Proposed)

### Packages and imports (`adapters-agree`)

**ARCH-002 ports-in-kernel-adapters-in-host**
- §2.2: the platform gate that a package declares is deleted. `host` MUST be the only package that imports a Node builtin, except `node:path`.
- §3.2 adds: the memory adapter MUST give the same answer as the real one for every operation of the port.

**ARCH-003 workspace-package-graph**
- §1: `config` MUST depend only on `kernel`. A domain MUST NOT import `config`; `cli` hands it the resolved values. `eject` MUST depend only on `kernel`. The package and the command `eval` are called `evals`. (Decided: ticket 98. Proposed: domains never import `config`)
- §1.5 adds: a test helper in `src/` MAY import only the testing export of `host`. ARCH-018 acceptance-suites says what a suite may import.
- §1, new: a tooling folder MAY import the entry points of a package, and MUST NOT read its private files by path. A package MUST NOT import `tooling/`, except from its folder `acceptance/`.
- §2.2: tooling folders MUST have a zone too.
- §2.3: the check MUST compare entry points, not only package names. §1 stays the one independent list.

**ARCH-004 embedded-assets-through-the-generated-manifest**
- §2 and §3 name the folder `tooling/` instead of `scripts/`. An id MUST NOT leave its asset root.

**HDEP-002 version-ranges**: §1.1 also covers a `package.json` in a tooling folder or a grader kit that ships.
**HDEP-003 dependency-graph-base**: §2.2 names `project.zones`. When `project.zones` is set, a file without a zone MUST fail.
**HMOD-001 source-layout**: the options of the plugin in `.oxlintrc.json` replace `packageGlob`. §1.2: a script that people or CI start is an entry point too.
**HMOD-002 file-classifiers-and-names**: §1.2 adds `.acceptance.test` to the lanes and allows `.testing` for test support.
**HMOD-003 types-classifier**: §1.1 also covers a type that a file exports by default or in a list.
**HMOD-004 pure-classifier**: §3.1: a pure file MUST NOT import an impure one, also of its own zone. Every zone gets a part for its `*.pure.ts` files, without a list of packages. The graph check MUST see this.
**HMOD-006 package-boundaries**: §2.1 and §3.1 name `mayImport` and `mayUseNode`. §1.1 also holds for tools and test support.

### Code, tests and documents

**HCODE-001 lint-and-format-toolchain**: §3.1 `fallow` and `fallow-type-aware` MUST be exact versions, without a range. Imports MUST be sorted in every governed folder. (Proposed)
**HCODE-002 no-suppression-directives**: §1.2: governed are all code files that git tracks, except generated ones. The rule holds without a setting.
**HCODE-003 comments**: §1.2 and §1.3: the governed files and the files of a public API are settings of the plugin. §1.2 no longer exempts `fixtures/` in general, only files that are test data. §4.1: text after a marker MUST fail, also behind code.
**HCODE-004 pointer-markers**: §1.2: `decision:` MAY name a record in any folder `decision-records/` that the config governs. §2: a marker behind code on the same line MUST fail.
**HCODE-005 naming**: §1.1 also accepts the glossary of the file's own domain. §2.2 holds in any casing. §2.3 adds: a config key is a contract string, so `min…` and `max…` are allowed there. (Decided: Q22)
**HCODE-006 escalated-tech-debt**: §3 and §4: an override in `.oxlintrc.json` that switches a rule of the plugin off for some files MUST carry its reason and a link to the ticket that removes it. Review checks that the ticket is open. `adrExemptions`, `adrExemptionUnits` and the two audit files are no longer named.
**HTEST-001 test-determinism**: §2.2 also refuses `vi.stubEnv`. `it.fails` MAY stand only in an Acceptance test that states wanted behaviour, until the change that brings it.
**HTEST-002 test-shape**: §1.2 adds: an Acceptance runner holds the three blocks by itself.
**HDOC-001 document-folders**: §3.1 and §3.2: one pattern in `markdown` MAY govern many folders. §3.3 is deleted: a folder with documents that no rule selects MUST fail. §1.2 gets `references/` for unchanged texts from outside. §1.5: `project.documentFolders` names the docs folders, and `hancrafted markdown check` reads it. Without the key it demands nothing. §2 and §3 move into that command. (Proposed: `references/` and the end of §3.3)
**HDOC-002 document-types-and-fields**: §2.1 the type `vision` MAY have `verified` and `stale_after`, and the type `reference` is added. §3.1 names `hancrafted.config.yaml`.
**HDOC-004 glossaries**: §1.1 a tooling folder MAY have a glossary of its own, and the map MUST link it then.
**ARCH-016 what-a-skill-must-look-like**: §1 to §4 also hold for the skills in packages.

### Markdown (`markdown-answers`, `path-patterns`, `index-blocks`)

**MD-001 conformance-fixtures**: replaced by ARCH-018 acceptance-suites. What stays: every fault code that the config contract declares MUST appear in one refused case. The ADR keeps only this sentence.
**Decision record 0007-selector-is-two-literal-axes** is deleted. The new record says: a selector has the two axes `folders` and `fileNames`, and both accept wildcards. Reason: without them, a new package needs an entry in several lists.
**Decision record 0003 and 0012**: the names `hancrafted.config.yaml` and discover-then-resolve replace the old ones.

### Evals (`eval-evidence`)

The command `hancrafted eval` is renamed to `hancrafted evals`, without an alias.

**EVL-001 skill-eval-layout**: §1.1 `evals.suiteFolders` holds suites. §1.2 and §1.3: shared graders and fixtures are in `evals.sharedFolder`; the smoke suite is part of the Acceptance suite of the package.
**EVL-002 case-identity-and-scoring**: new §2.3: a case MUST have at least one grader that can fail it. A row without a grader, a run without a result and a selection without a case MUST fail.
**EVL-003 fixture-claims**: §2.2 a `derived` check MUST be declared by the suite that uses it. The pack MUST NOT name a check of one skill.
**ARCH-022 agent-permissions** also gets: a regrade MUST NOT need the opt-in variable unless a real judge runs, and its output MUST name the judge. (Decided in the round)
**EVL-004 grader-contracts**: §1 a shared grader is in `evals.sharedFolder`. New §5: a grader MUST answer `not graded` when its input is missing. That answer MUST NOT count as passed.

## 4. Deleted and unchanged

- **Deleted:** ARCH-007 update-manifest-compatibility-promise and ARCH-011 update-on-older-repos. No release before this one is supported. Their numbers are not used again.
- **Unchanged:** HADR-002 adr-layout-and-frontmatter, HADR-005 adr-symlink-claude-rules, HDEP-001 dependency-admission-bar, HDOC-003 decision-records, HDOC-005 approval-of-a-decision-record, HMOD-005 impure-classifier.
- **Decision record 0001-what-the-architecture-leaves-out:** the row "A package for `harness.config.json`" is deleted (Q10). The row "A port for prompts" stays. The row about the package graph names `project.zones`.

## 5. Renamed keys in every ADR

[The config contract](refactoring-config-contract.md) holds the full table. Each ADR that names `harness.config.json` or `markdown-harness.config.yaml` gets the new file and key, with no other change.

## 6. Glossary entries (Q18, words approved, sentences proposed)

- **Eject:** to copy a part of hancrafted into another repository, so that it runs there without the CLI. _Avoid_: export, vendor.
- **Gap test:** an Acceptance case that states wanted behaviour and fails today. The change that closes the gap removes its mark. _Avoid_: pending test, todo test.
- **Nested config:** a `hancrafted.config.yaml` in a folder below the root config. It alone governs the files of its folder. _Avoid_: child config, override.
- **Package approved:** the Maintainer has approved all Acceptance cases of a package, so its inside may change without a further question. _Avoid_: locked package.

## 7. The 21 open points and their answers

The Maintainer answered all 21 points on 1 January 2027. Points 6, 9, 10 and 20 changed after the two reviews. The others hold as first proposed.

**Structure**
1. ARCH-017 package-structure: the table of folders. `docs/` and a glossary in a tooling folder only when it has documents.
2. `fixtures/` and `evals/` inside packages go away; test support is `acceptance/support/` or `<name>.testing.ts`.
3. ARCH-003 workspace-package-graph: domains get resolved values and never import `config`.
4. HDOC-001 document-folders: the new kind `references/`, and a document folder that no rule governs fails.
5. HCODE-001 lint-and-format-toolchain: exact version for fallow, sorted imports everywhere.

**Config**
6. **Changed.** `adr.exemptions` leaves the contract entirely. An exemption is an override in the config of the tool that enforces the rule.
7. A broken user config is named and ignored; only `slot init` refuses it. A broken project config stops every run except `version`, `--help` and the agent hook.

**Records and state**
8. The table on state (section 2).
9. **Changed.** Commands that check, change or evaluate write a record, questions do not. Its start is written before any effect, so a run never does work and then reports only that the record failed.

**Verify**
10. **Changed.** A push needs tsc only when the project chose the integration `typecheck`.
11. A missing tool ends `verify` with 1. In `adr check` and `evals` it ends with 3, because there the tool is the whole command.
12. A push fails when `mutation` is chosen and fallow is missing. `evals` and `trivy` have no check before a push. This repository chooses `mutation` and has no script for it, so the Story of `verify-proves` adds the script first.
13. The time scale of tests in CI is always 1. A missing test report fails in CI and warns locally.

**Markdown**
14. `markdown index` changes nothing in a file without the markers and ends with 1. A block may list files that no rule governs.
15. With `link: false` a list shows the plain title, so the skill lists in `AGENTS.md` lose their backticks.
16. A link that leads out of the root ends `markdown check` with 2, as today.
17. `markdown index` creates a missing `index.md` at an exact path; `markdown check` fails on it.

**Eval**
18. A run without the opt-in, and a regrade or an export without a stored run, end with 2. A bad promptfoo option ends with 3, because it looks like a crash.
19. An eval config whose tests match no file is refused before an agent starts. A case without a grader still runs, and fails.

**Setup**
20. **Changed.** A project with a manifest that nobody can read is told to set aside `.hancrafted/manifest.json` and run `init`. Its run records stay. One without a manifest is told about `update --adopt`.
21. A pnpm or yarn project may choose integrations that install nothing. `init` creates no `package.json` for the markdown checks alone.

## 8. Approved cases that change, beyond the table "Expected approvals"

The Story changes these locked cases. The approval of this file covers them.

| Case | From | To | Reason |
| --- | --- | --- | --- |
| slots `slot-init/…/cannot-write` | 1 | 3 | the disk failed |
| slots `slot-init/…/settings-not-json`, `settings-not-an-object` | 1 | 2 | wrong config |
| slots `slot-init/…/check-new-file`, `check-other-profile` | 0 | 1 | a change is due, as in `update --check` |
| eval `start/`: `unknown-suite`, `unknown-commit`, `unknown-judge`, `effort-that-the-agent-lacks`, `claude-` and `copilot-without-the-opt-in` | 1 | 2 | wrong call or config |
| eval `start/`: `promptfoo-not-installed` | 1 | 3 | a tool is missing |
| eval `export/`: `phoenix-refuses-the-spans`, `phoenix-does-not-answer` | 1 | 3 | a service failed |
| eval: `run-is-not-stored`, `regrade-without-a-stored-run`, `no-finished-run`, `run-without-traces` | 1 | 2 | the call names something that does not exist |
| slots `slot-status/success/off-by-default` | pool off | pool on | the pool is on by default; the case gets another name and title |
| verify `plans/success/status` | pool off | pool on | the same. The Story `one-config` changes both |
| init `init/success/check`, `init/edge/check-with-uncommitted-changes` | 0 | 1 | changes are due |
| init `init/success/help`, `update/failure/manifest-of-an-unknown-schema`, `init/failure/origin-is-not-github` | text | text | better message |
| markdown `index/failure/one-module`, `command-line/success/help` | text | text | names what works; links to this repository |
| every case whose input or text names an old config file | old name | new name | one config |
| adr `failure/check-rule-crashed`, `failure/check-crash-as-json` | 1 | 3 | told in the round without a question: a crashed rule gives no answer. The JSON stays |
| adr `failure/check-archgate-killed`, `failure/check-archgate-unknown-exit-code`, `success/sync-restores` | text | text | names the reason; names a lost edit |
| slots `slot-init/failure/profile-of-the-project` | text | text | exit 2 stays; the line names the key in the project config |
| the conformance cases in `packages/markdown/fixtures/` | old place | `acceptance/` | same answers, other folder |
| `tooling/acceptance/layers.ts` | compares every file | leaves out `.hancrafted/runs/` in any folder | otherwise each run record breaks a case. One new case compares the records themselves |
| every locked case that calls `hancrafted eval` | `eval` | `evals` | the name decided in ticket 98. The gap cases call `evals` already |

The rows of this second table came later, with the last cases. The Maintainer approved them together with those cases: https://github.com/hancrafted/cli/issues/98#issuecomment-8291962384.

| Case | From | To | Reason |
| --- | --- | --- | --- |
| verify `checkout/failure/husky-is-not-installed` | no config | a config with `init.integrations: [husky]` | a folder `.husky/` alone no longer counts. The answer stays. With `own-defaults` |
| cli `success/help` | text | text | lists the new command `runs`. With `run-records` |
| host `agent-start/success/`: `copilot`, `copilot-with-a-trace`, `copilot-with-a-full-trace`, `copilot-with-every-choice`, and `agent-start/edge/copilot-as-another-program` | `--allow-tool=shell(bash:*)` | without that argument | ARCH-022 agent-permissions §2.1. With `agent-permissions` |
| verify `mutation/failure/`: `fallow-is-missing`, `fallow-fails` | 1 | 3 | fallow gave no answer about the score. Changed already, together with the code |
| adr `failure/sync-check-empty-project`, `edge/sync-folder-with-own-archgate` | the text about the code rules is a note on stdout | it is a reason for the 1, on stderr | ARCH-015 packs-are-the-source-of-shipped-adrs §5.1. With `setup-owns-what-it-wrote` |
| cli, the shared project `synced-with-hmod` | without the plugin of oxlint | with the plugin, its config and the link of HCODE-006 | the packs have them since `lint-plugin`, so the gap case `packs-come-from-the-config` could never pass. Changed already |
| init `init/success/keeps-line-endings-and-indent`, `setup-says-what-it-does/success/own-archgate-folder` | no word about the code rules | the note that nothing checks them | ARCH-015 packs-are-the-source-of-shipped-adrs §5.2. With `setup-says-what-it-does` |

The cases in `isolated-start/` of host keep `bash` for Copilot and Claude: ARCH-022 agent-permissions §2.4.

`scripts/binary-smoke.ts` is no locked file. It runs `adr sync --check` in a project without oxlint and expects 0, so the Story `setup-owns-what-it-wrote` gives this project a config of oxlint.

## 9. What has no gap test

- **`eject`:** ticket [131, eject](https://github.com/hancrafted/cli/issues/131) writes its cases first and asks for their approval. Run records, permissions, `document-folders`, `preflight` and the lists of `markdown audit` have gap tests now.
- **`version`, `--help` and `assess --hook` with a broken config or with only an old config file, and no pass stamp after `--config`:** the first works today, the second cannot be seen yet. The Story of ARCH-019 one-config adds both.
- **A chosen `mutation` whose tool is missing by hand, and a left-out default for each key:** the same Story adds one case for each default that a command shows.
- **Speed:** the Story of ARCH-020 nested-config measures the time to find and resolve the configs. The Story of `verify-proves` measures the time of a push with mutation tests. Each writes a report.
- **Imports, folders, names and lint:** the ADR rules and their tests check these, not a suite.
- **All 26 bugs** of `docs/reports/acceptance-suites.md` have a case.

## 10. Order that the cases need

All ADRs come first, in one pull request. Then the Stories of section 12, each in its own pull request. These rules fix their order:

1. `evals-rename` before every other Story with cases of that package. Until then, its gap cases stop at the unknown command and show nothing about their own reason. They were run with the old name before, and each failed for its own reason.
2. `lint-plugin` before `one-config` and before `package-structure`. Most shipped archgate rules read `sourceGlobs`, `packageGlob`, `jsdocGlobs` and `adrExemptions`, which the new config does not have. Without these keys they check nothing and stay green. `package-structure` needs the file name `<name>.testing.ts`, which HMOD-002 file-classifiers-and-names refuses until then.
3. `exit-codes` before `own-defaults` and `eval-evidence`. In `markdown`, the outcomes belong to `markdown-answers`, because one of its cases differs from today only by the exit code.
4. `one-config` before every other Story whose cases have `hancrafted.config.yaml` as input. It also moves the gap cases that build on a locked project or on a run of `init`, with the locked cases of section 8. Thirteen later gap cases have only an old config file too: three of `setup-owns-what-it-wrote` in `adr`, and ten of `run-records`. `one-config` refuses such a project, so it moves those that are there, and a Story that comes later moves its own. It changes the archgate rules of ARCH-003 workspace-package-graph, ARCH-014 this-repository-gates-itself and HDOC-001 document-folders to the new file. It brings `verify.gitHooks` for the shipped plans and the config of the user.
5. `path-patterns` before `nested-config`, `markdown-answers` and `document-folders`.
6. `own-defaults` and `nested-config` before `verify-proves`, because one case there needs `extends`.
7. `setup-says-what-it-does` after `one-config` and `own-defaults`, because its texts name both.
8. `run-records` before `agent-permissions`, which adds its own fields to the record.
9. `own-defaults`, `nested-config` and `one-config` before `agent-permissions`. Its cases of `verify` have a plan and steps of their own, `nested.excludeFolders` and `init.lintRules`.
10. `one-config` does not read `nested` yet. The cases `nested-folder-without-a-slash` and `excluded-folder-without-a-slash` belong to `nested-config`. They would pass too early, and a gap case that passes turns the suite red.

## 11. Own checks that exist already

HADR-004 adr-rules-files will demand an approval for each check that is own code. This list asks for that approval once, for what exists today. "Keep" is the proposal for every row that names no change. All paths are in `scripts/`.

| Own code | What it checks or makes | Why no existing tool does it |
| --- | --- | --- |
| `acceptance-lock`, `check-acceptance-lock` | approved Acceptance cases stay as approved | the rule compares two branches and reads the approval list |
| `check-links` | links between documents | `hancrafted markdown check` has no link check. Proposed: keep it until that command has one |
| `check-glossaries` | every domain has a glossary that the markdown config governs | Proposed: drop it when a wildcard in the config covers all domains |
| `check-skills.sh` | the shipped skills hold their contract | it knows the layout of this repository |
| `oxlint-no-verdict-assertion`, `oxlint-import-rules`, `oxlint-global-alias` | three lint rules | they are plugins of an existing tool. Proposed: they join the new plugin |
| `gen-agents`, `gen-embedded`, `gen-grader-kit`, `gen-fallowrc`, each with `--check` | generated files are current | each knows its own source |
| `eval-strip` | the package `eval` holds only the files and lines that were kept from the old skills repository | the list belongs to this repository. Proposed: drop it when the package moves to its new folders |
| `binary-smoke`, `install-smoke`, `linux-asset-check` | the built binary starts and installs | only the real binary can show it |
| `update-e2e`, `adopter-eval` | an update from two fixed old versions, and evals in another project | they need a second project. Proposed: drop the older version, which has no manifest and is not supported any more |
| `parity-init`, `template-fixed-point`, `freeze-init-fixture` | the files that `init` writes | Proposed: drop each one whose faults the Acceptance suite of `init` catches |
| `locale-parity` | the binary answers the same in every language setting | it needs many environments |
| `fake-cli-baseline` | the eval harness against stand-in programs | they imitate the agent harnesses |
| `plant-audit` | planted faults leave the tree clean | it reads the format of the audit scripts. Proposed: drop it with the audit files |
| the tests `knowledge-config`, `vitest-configs`, `oxfmt-adopter-parity`, `promptfoo-pin` | several configs agree with each other | they compare files that belong to different tools |
| `short-check` | an agent that starts here knows the visions | it asks real agents |

## 12. The Stories that the ADRs name

An ADR that describes something that does not exist yet has a paragraph "Not built yet" with the name of its Story. Section 10 gives the order where it matters.

| Story | Builds |
| --- | --- |
| `evals-rename` | the command and the package `evals` |
| `exit-codes` | named outcomes and the map `exitCodes` |
| `one-config` | `hancrafted.config.yaml`, the package `config`, `--root` and `--config` everywhere, `verify.gitHooks` for the shipped plans, the config of the user, the pool on by default, the search for eval suites |
| `path-patterns` | one matcher, wildcards in every key |
| `nested-config` | discover, then resolve |
| `own-defaults` | shipped plans, steps and profiles as plain values; own plans, also behind a hook; `preflight` |
| `verify-proves` | required checks, the stamp, the integration `typecheck` |
| `setup-owns-what-it-wrote` | manifest, recovery, kept parts, the answer to a run that was interrupted, an edited ADR of a dropped pack, and `adr sync --check` for a code rule that nothing checks |
| `setup-says-what-it-does` | the help of `init`, its questions, the exit code of `init --check` and the note for `archgate` without `oxlint`, whose cases are the group `note-about-code-rules` |
| `no-old-releases` | removes ARCH-007, ARCH-011 and the code for old releases |
| `one-integration` | `init` with a few integrations |
| `adr-sync-safety` | `adr sync` and `adr check` |
| `slot-minimum` | a minimum above the capacity, profiles and settings in `slots` |
| `adapters-agree` | ports, `host`, the package graph, tooling zones |
| `markdown-answers` | answers of `markdown`, `index-blocks` included |
| `document-folders` | HDOC-001 inside `hancrafted markdown check` |
| `lint-plugin` | the plugin for oxlint, the archgate rules without settings, and HCODE-006 escalated-tech-debt in two parts |
| `package-structure` | the folders of every package and tooling folder |
| `eval-evidence` | graders, cases and runs of evals |
| `agent-permissions` | limits for agents, `safety` |
| `run-records` | `.hancrafted/runs/` |
| `eject` | `hancrafted eject` |
