# Preview: the refactor Epic

This is a draft for review. The Maintainer has not approved it, and no ticket exists yet. After the approval it becomes one Epic with 35 sub-issues: 31 new Stories and 4 tickets that already exist. The finding numbers, such as 2.1, are those of the report `docs/reports/foundation-review-pass-2.md`, which must be on `main` first. This file is removed from the branch before the merge.

## Decide before I create it

1. **The order.** Setup and markdown lose their past early, the config moves next, and packages take their final form after that. Each package gets its Acceptance suite before anything else in it changes.
2. **#86 isolated-agents.** It moves the code that starts agents out of `eval` into `host`. I propose that Story 26 waits for it, so that this code moves only once, and that #86 itself waits for Story 4 and Story 6. The price: a delay of #86 delays ten Stories: this one and the nine that need it.
3. **Comments on six other tickets.** I propose one comment on each and adopt none:
   - #11 learnings-config-path: its migration step has no use any more.
   - #13 retire-npm-packages: its condition "the parity checks still pass" goes away.
   - #10 comment-character-advice: it edits a skill that Story 32 replaces.
   - #88 label-scoring: it reads tokens from the eval result of Story 26 and does not build its own.
   - #19 copilot-judge: it keeps the judge of existing evals, and Story 26 makes Copilot the default in this repository afterwards.
   - #15 unusual-projects: only a link.
4. **#71 one-setup-skill** needs your refinement before an agent can start it.

## Title

Every package follows the signed visions, and every check proves its result

## Epic text

### Problem Statement

Agents copy what they find. The review of the baseline commit `3cec3d69` found places where ADRs, instructions and code teach something else than the signed foundation documents. The worst: a check can pass without checking anything. In a test on a small project without the tools, `verify push` skipped all ten checks on a commit with a type error, printed PASS and stamped all ten.

### Solution Description

**Today:** the gate needs three other checkouts, two config files disagree, packages have different shapes, and no package has an Acceptance suite.

**After this Epic:** a fresh clone passes the gate. A check without evidence fails. One `hancrafted.config.yaml` governs everything, and the nearest one governs a file. Every package and tool has the same shape and a suite that proves its public behaviour. The eval harness can be copied into a repository that does not use the CLI.

The Maintainer kept ten goals: nothing for the past, trustworthy results, safe ownership, one config, shared contracts, uniform packages, Acceptance suites, evals, knowledge, and permissions with run records. The report holds the evidence for each.

### Acceptance Criteria

- **AC-1:** Given a fresh clone on a machine without other repositories, when `npm run gate` runs, then it passes.
- **AC-2:** Given each finding that the report marks as tested, when its repair is taken back, then a named test or gate step fails. AC-1 covers finding 1.2.
- **AC-3:** Given the list of exceptions of the layout rule, then it is empty. **The Epic is closed only when this holds.**
- **AC-4:** Given each package and tooling folder with runtime code, then it has an Acceptance suite that uses only the public interface, and the suite fails when its main behaviour is broken.
- **AC-5:** Given a repository without `hancrafted`, then an ejected eval suite runs there.
- **AC-6:** Given the 50 ADRs of the baseline, then each has the result that the report gives it, or the Maintainer decided otherwise.
- **AC-7:** Given the 86 numbered findings, then a Story closed each one, or the Maintainer dropped it with a reason.

### Limits for every Story

- **Decisions:** no Story decides a new term, ADR or deviation. It writes out what Story 1 approved. Where something new comes up, it stops that part and reports it. The rest goes on.
- **Foundation documents:** no Story changes what they say.
- **Compatibility:** none. Old names, paths and commands go without an alias.
- **Size:** if a Story does not fit one pull request, it is split before the work starts. The gate is green after each pull request.
- **Live agents and evals:** only on GitHub Copilot and only after the Maintainer approves the run. Story 26 also starts the other host harnesses once, each after its own approval.
- **Proof first:** the first criterion of a Story is written and fails before the change starts. Where a case already exists, it moves without a change to its expected answer.
- **Out of scope:** measuring whether agents work better stays in #50 information-architecture-eval.

### Order of the Stories

| Story | Title | Goals | Waits for |
| --- | --- | --- | --- |
| 1 | The Maintainer has approved every decision that the refactoring needs | all | nothing |
| 2 | Acceptance suites run, and the gate reports a package that has the wrong shape | 6, 7 | 1 |
| 3 | `adr sync` stops when it cannot read its input | 3, 7 | 2 |
| 4 | The real and the memory adapters behave the same | 7 | 2 |
| 5 | A pass stamp proves that every required check ran | 2, 7 | 3 |
| 6 | An eval without evidence cannot pass | 1, 2, 7 | 3 |
| 7 | Setup and update carry nothing for old releases | 1, 7 | 2 |
| 8 | The rules for code catch what their ADRs forbid | 2, 9 | 3, 7 |
| 9 | The rules for packages, tests and documents catch what their ADRs forbid | 2, 9 | 8 |
| 10 | The markdown command is proven without other checkouts | 1, 2, 7, 9 | 7 |
| 11 | Setup owns only what it wrote | 3 | 7 |
| 12 | `update --force=<path>` does not take back a kept part that already matches (adopts #9 force-kept-part) | 3 | 6, 11 |
| 13 | Exit codes mean the same in every command (adopts #70 exit-codes) | 5, 7 | 5, 6, 7, 10 |
| 14 | One file holds the configuration | 4, 7 | 4, 9, 12, 13 |
| 15 | Every ADR rule reads the new configuration | 4 | 14 |
| 16 | Hooks, CI and tools read the new configuration, and the old files are gone | 4 | 15 |
| 17 | The nearest config governs a file | 4 | 16 |
| 18 | A project can change every default that the factory ships | 4 | 16 |
| 19 | A project can take one integration, on any git host | 4, 9 | 11, 16 |
| 20 | A forbidden import fails the gate | 5 | 4, 5, 13, 16 |
| 21 | The markdown package looks like every other package | 5, 6 | 17, 18, 20 |
| 22 | The slot pool holds its own rules | 5 | 18, 20 |
| 23 | All other packages have the same folders and commands | 6 | 19, 22 |
| 24 | The tools that build and install the binary are proven | 6, 7 | 7, 16, 20 |
| 25 | `markdown index` writes a list into a chosen section of any file (adopts #75 index-into-section) | 6, 9 | 21 |
| 26 | An eval agent gets only the variables and tools that it needs | 10 | 4, 6, #86 |
| 27 | The evals package has one runner in one place | 6, 8 | 6, 16, 20, 26 |
| 28 | A new eval needs only a case and its proof | 7, 8 | 27 |
| 29 | The tools for documents and agent context are proven | 6, 7, 8 | 25, 28 |
| 30 | The tools for boundaries and maintenance are proven, and `scripts/` is gone | 5, 6, 7 | 24, 29 |
| 31 | The eval harness works in a repository without the CLI | 8 | 23, 28 |
| 32 | One skill replaces hancrafted-setup and harness-update (adopts #71 one-setup-skill) | 8, 9 | 12, 19, 31 |
| 33 | Every run says what it was allowed to do and what it cost | 10 | 19, 23, 28 |
| 34 | No document folder and no package skill escapes the checks | 9 | 21, 23, 27 |
| 35 | Each domain explains itself in current words | 9 | 30, 31, 34 |

**What can run at the same time.** After Story 2: Story 3, Story 4 and Story 7. Then `verify`, `eval`, the rules and `markdown`. These share `harness.config.json`, `package.json` and the packs in `packages/adr/packs/`, so they merge one after the other, and the later one runs the gate again.

## Stories

### Story 1: The Maintainer has approved every decision that the refactoring needs

Goals: all ten.

One pull request with documents only. It settles in one round what the later Stories need, so that they can run without a person (PV-07 decide-before-execution).

New ADRs, each with the pattern and its price:

1. Folders and command structure of every package and tooling folder.
2. Acceptance suites: where they are, how they are found, and what they may import.
3. `hancrafted.config.yaml`: how a file finds its config, what `extends` does, what a nested config may change, and what marks a project root.
4. Permissions of an agent, and what each run records.
5. Ejected parts: what a domain describes, and how a version and an edit are detected.

A new decision record says where each kind of state lives (PV-10 cloud-and-multi-machine). The record `0001-what-the-architecture-leaves-out` changes in two rows: the package for the config and the port for prompts. New terms go to the shared glossary, among them “Eject”. HDOC-001 document-folders gets the kind `references/` for unchanged external texts.

**Acceptance criteria**

1. Given the pull request, then the Maintainer has approved each new ADR, the decision record and each new term by name. A table lists every ADR that a later Story changes, with the new meaning in one sentence. A later Story only writes that text out.
2. Given an ADR that the code does not follow yet, then the table of criterion 1 names the difference and the Story that ends it, and the gate passes. The ADR itself names no ticket, as HADR-001 adr-content demands.
3. Given the decision record on state, then it names for CPU slots, pass stamps, the setup manifest, run records, recorded prompts and job state where each is kept, who can read it, and the PACELC trade-off where machines share it.
4. Given the open points, then each has an answer: the time scale of tests in CI, a forced file that is already equal, the smallest number of CPU slots, where imports are sorted, the place of the config reader, whether the start files of promptfoo and the trace viewer need a port, the open question of #70 exit-codes, and the four of #75 index-into-section.
5. No foundation document changed.

**Waits for:** nothing.

### Story 2: Acceptance suites run, and the gate reports a package that has the wrong shape

Goals: 6 uniform-packages, 7 acceptance-suites.

The gate finds `acceptance/` in every package and tooling folder, runs it in the fast or the slow lane, and checks the folders against the new ADR. The same checks cover `tooling/` before anything moves there. Each folder that differs today is on a list of exceptions, with the Story that removes it. The rows come from the table of the first Story. The list also replaces the fixed reference to an old plan in HCODE-006 escalated-tech-debt.

**Acceptance criteria**

1. Given a failing test in `packages/slots/acceptance/`, when the gate runs, then it fails. Today it passes.
2. Given a type error in a test under `packages/eval/src`, when the type check runs, then it fails. Today it passes.
3. Given a new package without a required folder, when the gate runs, then it fails. Given an exception for a folder that already has the right form, then it fails too.
4. Given a slow test in a tooling folder, then only the slow lane runs it.
5. Given a new file anywhere under `tooling/`, then the types, the lint, the tests and the classifiers cover it. A planted fault in a trial folder shows it.

**Findings of the report:** 2.10, 6.2, 9.8, S.9.

**ADRs that change:** HCODE-006 escalated-tech-debt.

**Waits for:** Story 1.

### Story 3: `adr sync` stops when it cannot read its input

Goals: 3 safe-ownership, 7 acceptance-suites.

The packs of rules belong to `adr`, so its Acceptance suite comes before any rule changes.

**Acceptance criteria**

1. The Acceptance suite of `adr` covers a sync, a second sync without changes, and a failed read, through the public command.
2. Given a list of packs that cannot be read, when `adr sync` runs, then it changes nothing and fails. Today it answers as if there were no packs.
3. Given a test in `acceptance/` that uses the real clock or chance, then the rule for deterministic tests reports it.

**Findings of the report:** 3.4.

**ADRs that change:** ARCH-015 packs-are-the-source-of-shipped-adrs, HTEST-001 test-determinism.

**Waits for:** Story 2.

### Story 4: The real and the memory adapters behave the same

Goals: 7 acceptance-suites.

A small Story that comes early, because #86 isolated-agents moves code into `host`.

**Acceptance criteria**

1. The Acceptance suite of `host` runs the same cases against both sets of adapters, through public imports only.
2. Given one adapter that is broken on purpose, then the suite fails.

**Waits for:** Story 2.

### Story 5: A pass stamp proves that every required check ran

Goals: 2 trustworthy-results, 7 acceptance-suites.

`hancrafted verify` records what happened and not what was planned. A plan says for each step whether it is required, optional or not applicable.

**Acceptance criteria**

1. The Acceptance suite of `verify` covers success, a skipped required step, a missing report and the reuse of a stamp, through the public command.
2. Given a project without the tools and a commit with a type error, when `verify push` runs, then it fails and writes no stamp.
3. Given a report without a duration, when the time budget is checked in CI, then the check fails.
4. Given a code file that is renamed into a documents folder, then the plan still treats the change as code.
5. Given the schedule on GitHub, then the workflow starts the full slow lane every night. The report of this Story names the first nightly run after the merge.
6. Given `smoke:install`, then it is in a plan, or ARCH-014 names the exception.
7. Given a test step in CI, then its time budget uses the scale that the first Story decided.
8. Given a push, then the mutation check runs, or no plan names it.

**Findings of the report:** 2.1, 2.2, 2.3, 2.4, 2.7, 2.8.

**ADRs that change:** ARCH-014 this-repository-gates-itself, HTEST-003 test-lanes.

**Waits for:** Story 3.

### Story 6: An eval without evidence cannot pass

Goals: 1 nothing-for-the-past, 2 trustworthy-results, 7 acceptance-suites.

The runner refuses a run without a result and a case without a grader. What only served the old skills repository is deleted: the import list, the rehearsal script and two old file IDs.

**Acceptance criteria**

1. The Acceptance suite of `eval` runs offline with the stand-in agent and covers a passing case, a failing case, an empty selection and a missing result.
2. Given a promptfoo process that ends with 0 and writes no result, then the run fails.
3. Given a case without `assert`, then the rule fails. Given a result row without a grader, then the report does not show it as passed.
4. Given a search for `eval-strip` and `dogfood-rehearsal`, then nothing outside the reports uses them.
5. Every existing suite gives the same offline result as before.

**Findings of the report:** 1.3, 1.4, 2.5, 2.9.

**ADRs that change:** EVL-002 case-identity-and-scoring.

**Waits for:** Story 3.

### Story 7: Setup and update carry nothing for old releases

Goals: 1 nothing-for-the-past, 7 acceptance-suites.

`init` and `update` lose their migrations, frozen old shapes and the search for a base in the git history. The comparison of the `init` output with an old release goes too: `parity-init`, its baseline, its list of allowed differences and the pinned checkouts that only it uses. ARCH-007 update-manifest-compatibility-promise and ARCH-011 update-on-older-repos are deleted. A project with an unknown manifest needs a fresh setup. The refusal of unknown data and the lock protection for current installers stay.

**Acceptance criteria**

1. The Acceptance suite of `init` covers a setup, a second run, a named force and an interrupted update, through the public commands.
2. Given a manifest of an unknown version, when `update` runs, then it changes nothing and says that a fresh setup is needed.
3. Given a test helper with a fixed time limit, then the check of time limits reports it.
4. Given a changed ADR text in a pack, then CI passes without an entry in a list of allowed differences.
5. Given a search for the deleted ADRs, the predecessor checks and the old release fixtures, then nothing outside the reports uses them.
6. #11 learnings-config-path has a comment that its migration step is no longer needed. The Maintainer approves the comment first.

**Findings of the report:** 1.1, 6.3.

**ADRs that change:** ARCH-007 update-manifest-compatibility-promise (deleted), ARCH-010 update-installed-state, ARCH-011 update-on-older-repos (deleted).

**Waits for:** Story 2.

### Story 8: The rules for code catch what their ADRs forbid

Goals: 2 trustworthy-results, 9 knowledge.

The rules of the groups HCODE and HADR agree with their texts again. Each repaired gap gets the example that slips through today.

**Acceptance criteria**

1. Given `delayMS`, a marker that names a quoted key which is no rule, and `x(); // debt: fix it later`, then the gate reports each one. Today all three pass.
2. Given a ban on a check that spans several lines, then the rule reports it.
3. Given a repository that declares a config and a rule that finds no file to check, then the rule fails.
4. Given a pointer to a decision record inside a package, then the rule accepts it, and it reports a pointer without a target.
5. Given an ADR whose body has a form that HADR-003 adr-body-shape does not describe, then the rule reports it.
6. `fallow` has one exact version, and imports are sorted where the first Story decided. The sorting is a pull request of its own, merged while no other Story is open.

**Findings of the report:** 2.6, 2.12, 2.13, 9.4, 9.7.

**ADRs that change:** HADR-003 adr-body-shape, HADR-006 adr-rule-markers, HCODE-001 lint-and-format-toolchain, HCODE-002 no-suppression-directives, HCODE-003 comments, HCODE-004 pointer-markers, HCODE-005 naming.

**Waits for:** Story 3, Story 7.

### Story 9: The rules for packages, tests and documents catch what their ADRs forbid

Goals: 2 trustworthy-results, 9 knowledge.

The same for the groups HDEP, HMOD, HTEST and HDOC.

**Acceptance criteria**

1. Given one example for each gap that the report names in HMOD-003 types-classifier, HTEST-002 test-shape and HDEP-002 version-ranges, then the gate reports it.
2. Given a foundation document without a signature or a review date, then the field table, the rule and the signed guide give the same answer.
3. Given ARCH-003 workspace-package-graph, then its rule points to the ADR and not to an old report.

**Findings of the report:** 2.6, 9.5, 9.11.

**ADRs that change:** HDEP-002 version-ranges, HDOC-002 document-types-and-fields, HMOD-003 types-classifier, HTEST-002 test-shape.

**Waits for:** Story 8.

### Story 10: The markdown command is proven without other checkouts

Goals: 1 nothing-for-the-past, 2 trustworthy-results, 7 acceptance-suites, 9 knowledge.

The conformance cases that call the public command become the Acceptance suite of `markdown`. The comparison with the old command and three other repositories is deleted, also from the release workflow and from the test in `cli` that lists the plans. The expected answers do not change in the move.

**Acceptance criteria**

1. The Acceptance suite of `markdown` holds every public conformance case with its expected answer unchanged. The check of private type files stays apart from it.
2. Given a fresh clone on a machine without the other repositories, when `npm run gate` runs, then it passes. Today it fails.
3. Given a rule for a folder whose name starts with a dot, then `markdown check` reads that folder or refuses the rule. Today it checks 0 files and passes.
4. Given an approval on 31 February, then the check reports it.

**Findings of the report:** 1.2, 2.11, 9.6.

**ADRs that change:** MD-001 conformance-fixtures.

**Waits for:** Story 7.

### Story 11: Setup owns only what it wrote

Goals: 3 safe-ownership.

The manifest records files that setup wrote or found equal, and nothing else. Recovery after an interruption touches only these files.

**Acceptance criteria**

1. Given a project with its own `tsconfig.json`, when `init` keeps it, then the manifest does not list it as written.
2. Given a file that another program creates during a setup that fails, then recovery leaves it alone and reports it.
3. Given a `prepare` script that only starts like ours, then setup does not run it.
4. Given an unexpected results path, then the script for the stand-in baseline deletes nothing.

**Findings of the report:** 3.1, 3.3, 3.5, 3.6.

**ADRs that change:** ARCH-006 update-manifest, ARCH-012 update-apply-order-and-exit-codes, ARCH-013 update-adopt.

**Waits for:** Story 7.

### Story 12: `update --force=<path>` does not take back a kept part that already matches

Goals: 3 safe-ownership.

Adopts #9 force-kept-part unchanged. Its decision is part of the first Story.

**Acceptance criteria**

1. The criteria of the ticket hold.

**Findings of the report:** 3.2.

**ADRs that change:** ARCH-008 update-ownership-policies-and-decision-table, ARCH-009 what-force-and-keep-take.

**Waits for:** Story 6, Story 11.

### Story 13: Exit codes mean the same in every command

Goals: 5 shared-contracts, 7 acceptance-suites.

Adopts #70 exit-codes. It is the first Story that changes `slots` and `cli`, so it gains one criterion.

**Acceptance criteria**

1. **Added:** the Acceptance suites of `slots` and `cli` exist. They cover an impossible minimum, the pool switched off, the choice of a command and each exit code.
2. The criteria of the ticket hold.

**Findings of the report:** 5.4.

**ADRs that change:** ARCH-001 one-binary-one-command-contract.

**Waits for:** Story 5, Story 6, Story 7, Story 10.

### Story 14: One file holds the configuration

Goals: 4 one-config, 7 acceptance-suites.

`hancrafted.config.yaml` at the root is the only file that a person edits. Every command reads it through one reader, which gets a package of its own if the first Story decides so. Where a rule or a tool still needs one of the two old files, it is generated and not edited.

**Acceptance criteria**

1. The Acceptance suite of the config reader covers a valid file, a missing file, a syntax error and an unknown key. The reader is in the place that the first Story decided, and ARCH-003 workspace-package-graph lists it.
2. Given one value in the config, then every command answers with the same value and can say where it comes from.
3. Given a config with a syntax error or an unknown key, then every command fails with the file and the line. Today one reader ignores the error.
4. Given a changed config, then an old pass stamp no longer counts.
5. Given a hand-edited generated file, then the gate reports it.

**Findings of the report:** 4.1.

**ADRs that change:** ARCH-003 workspace-package-graph.

**Waits for:** Story 4, Story 9, Story 12, Story 13.

### Story 15: Every ADR rule reads the new configuration

Goals: 4 one-config.

The rules and the ADR texts move to `hancrafted.config.yaml`. About 28 ADR texts name an old file.

**Acceptance criteria**

1. Given a changed value in the config, then each rule that uses it changes its answer.
2. Given a config that a rule cannot read, then the rule fails, and it does not fall back to a default without a word.
3. Given a search in `.archgate/` and `packages/adr/packs/`, then no text or rule names one of the two old root files.

**Findings of the report:** 4.2.

**ADRs that change:** HADR-001 adr-content, HADR-004 adr-rules-files.

**Waits for:** Story 14.

### Story 16: Hooks, CI and tools read the new configuration, and the old files are gone

Goals: 4 one-config.

What `init` generates, the hooks, CI and the scripts move over. Project settings that sit in scripts move into the config. The two old root files are deleted.

**Acceptance criteria**

1. Given a search for `harness.config.json` and the root `markdown-harness.config.yaml`, then only reports and older decision records name them. The nested files follow in the next config Story.
2. Given one example project, then a command, an ADR rule, a hook and CI resolve the same values.
3. Given `scripts/fallow-config.ts` and `scripts/check-skills.sh`, then they hold no setting of this project.

**Findings of the report:** S.1.

**Waits for:** Story 15.

### Story 17: The nearest config governs a file

Goals: 4 one-config.

A folder can have its own `hancrafted.config.yaml`. It inherits only what `extends` names. It cannot weaken what the repository demands.

**Acceptance criteria**

1. Given a nested config, when a command runs at the root or in the folder, then it gives the same answer for the same file, and checks each file once.
2. Given a nested config that changes a plan, a budget, a package edge or a safety setting, then the command refuses it.
3. Given an `extends` with a cycle or without a target, then the command fails and names it.
4. Given a nested config, then the folder does not become a project root and gets no `.archgate/` of its own.
5. Given a document folder, then one entry in the config is enough.
6. Given the seven nested `markdown-harness.config.yaml` files, then each has become a nested `hancrafted.config.yaml`. The one in `skills/learnings/` waits for #11 learnings-config-path if that is still open.

**Findings of the report:** 4.7, S.2.

**Waits for:** Story 16.

### Story 18: A project can change every default that the factory ships

Goals: 4 one-config.

Plans, the roles of front matter fields and the list of packs become values of the project config. Slot profiles become values of the user's own settings. The shipped defaults use the same mechanism.

**Acceptance criteria**

1. Given a project with its own plan and its own fast lane, then `verify` runs it. The checks that PV-01 engineer-for-proof demands cannot be removed.
2. Given a project that uses other names for `title` and `description`, then the index and the checks work the same.
3. Given a slot profile in the user's own settings, then the pool uses it like a shipped one. A project config cannot set one, because all repositories share the CPU slots of the machine.
4. Given a new pack in the catalog, then no code changes.

**Findings of the report:** 4.3, 4.4, 4.8.

**Waits for:** Story 16.

### Story 19: A project can take one integration, on any git host

Goals: 4 one-config, 9 knowledge.

Each integration brings only its own files and conditions. The GitHub parts need GitHub, and the others do not.

**Acceptance criteria**

1. Given a repository on GitLab, when only the markdown integration is chosen, then setup works.
2. Given only the markdown integration, then `.npmrc`, `.nvmrc`, `tsconfig.json`, TypeScript and the fields in `package.json` that it does not use are not added.
3. Given a new project, then its example documents use the document types that its own checks accept.

**Findings of the report:** 4.5, 4.6, 9.3.

**Waits for:** Story 11, Story 16.

### Story 20: A forbidden import fails the gate

Goals: 5 shared-contracts.

The gate checks real entry points and the difference between pure and impure files. Tests use a public set of adapters in memory. The list of packages has one source and one independent upper limit.

**Acceptance criteria**

1. Given a pure file that imports an impure file of its own zone, then the gate fails. Today it passes.
2. Given a test helper of `init`, then it imports only the testing export of `host`.
3. Given a new command, then the source and the upper limit both name it, and the gate fails when they differ.
4. Given the prompt for a choice and the clock, then every package uses one shared contract.
5. The decisions that the report names in effectful files are in pure files with a test of their own.

**Findings of the report:** 5.1, 5.2, 5.3, 5.7, S.4.

**ADRs that change:** ARCH-002 ports-in-kernel-adapters-in-host, ARCH-003 workspace-package-graph, HDEP-003 dependency-graph-base, HMOD-004 pure-classifier.

**Waits for:** Story 4, Story 5, Story 13, Story 16.

### Story 21: The markdown package looks like every other package

Goals: 5 shared-contracts, 6 uniform-packages.

The nested packages inside `markdown` become plain folders of one package. It uses the shared file system port, so its exception in ARCH-001 one-binary-one-command-contract ends.

**Acceptance criteria**

1. The Acceptance suite passes, and no expected answer changed.
2. Given an import of a private file of another part, then the gate fails.
3. The checks of a rule list exist once, and each command form is documented or gone.
4. The exception for `markdown` is removed from the list.

**Findings of the report:** 5.6, S.5, S.11.

**ADRs that change:** HMOD-006 package-boundaries.

**Waits for:** Story 17, Story 18, Story 20.

### Story 22: The slot pool holds its own rules

Goals: 5 shared-contracts.

Behaviour first, before any file moves. The rules of the slot pool move from `cli` into `slots`.

**Acceptance criteria**

1. Given a request for more CPU slots than the machine has, then the answer follows ARCH-005 machine-wide-slot-pool, and the suite says so first.
2. Given `--check`, then every command that has it writes nothing and answers in the same way.
3. Given two machines with another language, then waiting requests get the same order.
4. Given the two locks, then they share their mechanics and keep their different answers to a failure, or the Story says why sharing costs more.

**Findings of the report:** 5.5, 5.8, 5.9, S.8, S.12.

**ADRs that change:** ARCH-005 machine-wide-slot-pool.

**Waits for:** Story 18, Story 20.

### Story 23: All other packages have the same folders and commands

Goals: 6 uniform-packages.

`adr`, `cli`, `host`, `init`, `kernel`, `slots` and `verify` get the folders and the command structure of the ADR. Each package is a pull request of its own.

**Acceptance criteria**

1. Every Acceptance suite passes unchanged.
2. Given any command, then its factory, its arguments and its subcommands are in the same places.
3. Test support has one folder name, and the rule for comments covers it.
4. The exceptions for these packages are removed from the list.

**Findings of the report:** 6.1, 6.4, S.10.

**ADRs that change:** HMOD-001 source-layout.

**Waits for:** Story 19, Story 22.

### Story 24: The tools that build and install the binary are proven

Goals: 6 uniform-packages, 7 acceptance-suites.

The scripts for building, signing, installing and testing the binary move to `tooling/distribution/`, with the same folders as a package.

**Acceptance criteria**

1. The Acceptance suite installs the current binary in an empty folder and uses it without a checkout.
2. Given a file that the binary needs and that is missing from the generated list, then the gate fails.
3. The install and Windows workflows pass on the branch, and a test proves that each path in the release workflow exists. The next release, which only the Maintainer starts, proves the rest.

**ADRs that change:** ARCH-004 embedded-assets-through-the-generated-manifest.

**Waits for:** Story 7, Story 16, Story 20.

### Story 25: `markdown index` writes a list into a chosen section of any file

Goals: 6 uniform-packages, 9 knowledge.

Adopts #75 index-into-section. It comes before the tools for documents, so that they are not moved and then deleted.

**Acceptance criteria**

1. The criteria of the ticket hold. Its open questions are settled in the first Story.

**Waits for:** Story 21.

### Story 26: An eval agent gets only the variables and tools that it needs

Goals: 10 permissions-and-records.

The runner passes named variables instead of the whole shell environment. In this repository the agent and the judge run on GitHub Copilot unless somebody chooses otherwise. These settings are in the `promptfooconfig.yaml` of a suite, so they also work without the CLI. The result of an eval records tokens and duration.

**Acceptance criteria**

1. Given a secret in the shell that the `promptfooconfig.yaml` does not name, then the stand-in agent cannot see it.
2. Given a case that names no shell, then the agent gets no general right to use one. Where a host harness cannot limit it, the record of the run says so.
3. Given a variable that a host harness needs and that is missing, then the run stops and names it.
4. Given an eval run, then its result holds the duration and the tokens of the agent and of the judge, or “not available”. #88 label-scoring reads them from here.
5. Given no choice of a judge in this repository, then Copilot judges.
6. Each host harness starts once with the reduced environment. The Maintainer approves these runs first.

**Findings of the report:** 10.1, 10.2, 10.5, 10.6.

**Waits for:** Story 4, Story 6, #86 isolated-agents.

### Story 27: The evals package has one runner in one place

Goals: 6 uniform-packages, 8 evals.

The package and the command are called `evals`. The runner is in `packages/evals/src/`, the smoke suite in `packages/evals/acceptance/`, and the suites of this repository in `evals/skills/`. The rules move in the same change, so that no file loses its check.

**Acceptance criteria**

1. The Acceptance suite and every offline suite give the same results before and after the move.
2. Given a broken case planted in each new folder, then the matching EVL rule reports it.
3. Given a network call or a process start in the package, then it uses a port, or the first Story allowed it.
4. Given a judge test, then it starts the source under test and not an installed `hancrafted`.
5. The exceptions for `eval` are removed from the list.

**Findings of the report:** 8.1, 8.5, 8.6, S.7.

**ADRs that change:** EVL-001 skill-eval-layout.

**Waits for:** Story 6, Story 16, Story 20, Story 26.

### Story 28: A new eval needs only a case and its proof

Goals: 7 acceptance-suites, 8 evals.

Shared graders and fixtures are in `evals/shared/`. One implementation checks the good and bad examples, and one contract says how a grader is built. The scripts around evals move to `tooling/evals/`.

**Acceptance criteria**

1. The Acceptance suite of `tooling/evals/` proves offline that an example suite works in an empty project.
2. Given a new skill with an existing grader, then an eval needs one suite folder and no change outside it.
3. Given a reply that only claims a file was written, then the smoke grader fails it. The same holds for the refine grader `runs-preflight-on-branch`.
4. Given two graders that differ by a constant, then they share their code and keep their names.
5. Given a missing input, then every shared grader answers “not graded” and not “passed”.
6. One refine run on GitHub Copilot has no case below its recorded baseline. It starts only after the Maintainer approves it.

**Findings of the report:** 8.2, 8.3, 8.4, S.13.

**ADRs that change:** EVL-003 fixture-claims, EVL-004 grader-contracts.

**Waits for:** Story 27.

### Story 29: The tools for documents and agent context are proven

Goals: 6 uniform-packages, 7 acceptance-suites, 8 evals.

The scripts for lists, links and glossaries move to `tooling/knowledge/`, and those for the context of agents to `tooling/context/`.

**Acceptance criteria**

1. The Acceptance suite of `tooling/knowledge/` writes the lists once and then finds a broken link and a missing signature.
2. The Acceptance suite of `tooling/context/` shows which signed documents a new worker can find, without a paid run.
3. Given `short-check`, then it uses the eval runner, or the Story shows what the runner cannot observe.

**Findings of the report:** S.14.

**Waits for:** Story 25, Story 28.

### Story 30: The tools for boundaries and maintenance are proven, and `scripts/` is gone

Goals: 5 shared-contracts, 6 uniform-packages, 7 acceptance-suites.

The remaining scripts move to `tooling/boundaries/` and `tooling/maintenance/`, or are deleted.

**Acceptance criteria**

1. The Acceptance suite of `tooling/boundaries/` tells an allowed import from a forbidden one in a new package.
2. The Acceptance suite of `tooling/maintenance/` shows that a cleanup leaves other work alone.
3. Given a tool that reads a private file of a package by its path, then the gate fails.
4. Given a pattern with `**/`, then the plan and the boundary check match the same files.
5. The folder `scripts/` does not exist, and its exceptions are removed from the list.

**Findings of the report:** S.3, S.6.

**ADRs that change:** HMOD-002 file-classifiers-and-names.

**Waits for:** Story 24, Story 29.

### Story 31: The eval harness works in a repository without the CLI

Goals: 8 evals.

`hancrafted eject` is a command of its own, because more parts will follow. `hancrafted eject evals <folder>` copies the sources, adds the npm packages and the `eval` script, and creates an example suite with its `promptfooconfig.yaml` if there is none. The copied runner reads its variables and its judge from that file. `<folder>` is the root of the other repository. There, `evals/harness/ejected.json` holds the version and one hash for each file. The domain describes what to copy, and `eject` does the rest.

A trial worked on 2026-12-30: 97 copied files ran the example suite without the CLI, and the hashes named the one edited file. It used the stand-in agent and linked npm packages.

**Acceptance criteria**

1. The Acceptance suite of `eject` starts in an empty repository with a GitLab remote and no `hancrafted` on the path. After `npm install`, a good case passes and a broken one fails.
2. Given an untouched copy, when `eject evals` runs again with a newer version, then it replaces the files and changes no suite.
3. Given an edited file, then it writes nothing and names the file. `--check` shows the version and the edited files.
4. Given `node` and the ejected copy, then an offline check runs each grader against its good and bad examples.
5. A small skill is copied along. It says how to write a case, run it and read the result, and does not mention the CLI.
6. `init` copies its grader files with the same function. `cli` connects them, so ARCH-003 workspace-package-graph lists the new package and needs no edge between the two.
7. `eject` has a product page.
8. One case runs with a real agent in the ejected copy, on GitHub Copilot, after the Maintainer approves it.

**ADRs that change:** ARCH-003 workspace-package-graph.

**Waits for:** Story 23, Story 28.

### Story 32: One skill replaces hancrafted-setup and harness-update

Goals: 8 evals, 9 knowledge.

Adopts #71 one-setup-skill. The Maintainer refines it first. **Not ready to start** before that. One input is fixed: with the CLI and this skill, the Maintainer can eject, update and operate the eval harness in another repository.

**Acceptance criteria**

1. The criteria of the refined ticket hold.
2. **Added:** given an ejected copy with one edited file, then an agent with this skill updates it and keeps the edit.

**Waits for:** Story 12, Story 19, Story 31.

### Story 33: Every run says what it was allowed to do and what it cost

Goals: 10 permissions-and-records.

Safety layers are on by default in a new project, and only a person can switch them off. Each run records its rights, outcome, duration and tokens. Recorded prompts and replies stay on the machine.

**Acceptance criteria**

1. Given a new project, then the sandbox is on where the host harness has one, and an agent cannot change the config of its own checks.
2. Given a project without the tracker integration, then its settings hold no right to write tickets.
3. Given any command, then its record names the version, outcome and duration. For an eval it takes the tokens from the result.
4. Given a safety layer that is off, then the record names it.
5. Given the record of a run, then it holds no prompt and no reply.

**Findings of the report:** 10.2, 10.3, 10.4.

**Waits for:** Story 19, Story 23, Story 28.

### Story 34: No document folder and no package skill escapes the checks

Goals: 9 knowledge.

The rules for skills and document folders cover what they miss today.

**Acceptance criteria**

1. Given a document folder that no rule covers, then the gate reports it.
2. Given a skill inside a package, then the skill rule checks it, and every script that it calls exists.
3. Given `docs/okf/`, then its text is unchanged and in a `references/` folder.

**Findings of the report:** 9.9, 9.10, 9.12, S.17.

**ADRs that change:** ARCH-016 what-a-skill-must-look-like, HDOC-001 document-folders.

**Waits for:** Story 21, Story 23, Story 27.

### Story 35: Each domain explains itself in current words

Goals: 9 knowledge.

Every domain has a product page that says what it does today. Old product texts are updated or removed.

**Acceptance criteria**

1. Given each domain, then `docs/product/` has a page, and the index leads to it.
2. Given a search for the old executable, the npm install and the count of integrations, then no current document names them.
3. Given the glossaries, then “Package” has one meaning, the approved terms are there, and no other term was added.
4. Given a product page, then measurements are in a dated report and linked.
5. Given the output of a command or an index that shows an ID, then a slug stands beside it.
6. Given an ADR and a decision record on the same subject, then only one of them holds the decision.

**Findings of the report:** 9.1, 9.2, 9.13, S.15, S.16.

**ADRs that change:** HDOC-004 glossaries.

**Waits for:** Story 30, Story 31, Story 34.

