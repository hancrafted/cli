---
title: Review of the foundation documents before their signature
description: What four independent reviewers found in the draft visions, the principles and AGENTS.md, which findings survived an attempt to refute them, and what the Maintainer decides. Open it for the reason behind a changed tenet, or for the leads of pass 2.
type: report
date: 2026-12-29
---

# Review of the foundation documents before their signature

This is pass 1 of [hancrafted/cli#98](https://github.com/hancrafted/cli/issues/98). It tested the five foundation documents against each other, the ADRs, the documents, the code, the open tickets and the Maintainer's messages. Every `path:line` below is a place at commit `d012cc0e`.

> [!IMPORTANT]
> **Result.** 31 findings hold. 29 have a proposed text, one stays as it is by decision of the Maintainer (30), and one was done together with the signature (31). 9 of 25 claims fell in the attempt to refute them. All ten principles stay as they are. Six tenets are new: SA-07 (one structure for every package), which ticket 98 decided, and PV-08 (safety layers), PV-09 (configurable defaults), PV-10 (several machines), IA-09 (same thing, same place) and SA-08 (no opinions in the core) from the vision candidates. The Maintainer has decided all vision candidates. The Maintainer then reviewed the texts in [hancrafted/cli#105](https://github.com/hancrafted/cli/pull/105), had some of them changed there, and signed them on 2026-12-30. Where a text or a title below differs from the documents, the documents hold.

## How the review ran

| Reviewer | Model that ran | Where | Findings | Found the planted contradiction |
| --- | --- | --- | --- | --- |
| Astra | `gpt-6.3-astra`, medium effort, long context | GitHub Copilot | 19 | yes |
| Carbon | `gemini-4-carbon`, medium effort, long context | GitHub Copilot | 20 | yes |
| Opus | `claude-opus-5-5`, medium effort | Claude | 20 | yes |
| Fable | `claude-fable-5-2`, medium effort | Claude | 18 | yes |

- **Copies:** each reviewer had its own export of `d012cc0e` without the history, as a new repository. After the run, `git status` was empty in each copy, and a comparison with the export showed one changed file: the one with the planted sentence.
- **Independence:** each reviewer was a separate process that got the same brief and only tools to read and search. None received another review or was told of a planted sentence. Each copy held `docs/agents/skill-home/learnings/refine/records/2026-12-29-vision-review.md`, whose name sounds like a review. It records how ticket 98 was refined and holds no review. Carbon read it; Opus and Fable left it out.
- **The plant:** one sentence in PV-07 let an agent add a glossary term during the work, against IA-07. All four reported it, so none counts as weak evidence. It is not among the findings below.
- **Context size:** the Copilot catalogue lists 1,050,000 prompt tokens for Astra and 936,000 for Carbon. Both accepted long context in a short test. No request of that size was sent.
- **Cost on Copilot:** 1,860 AI credits for the reviews and refutations, of which Carbon's review took 1,444. The short tests before them are not included.
- **Who opened the cited places:** the agent that merged the reviews, a Claude Opus 5.6 session that wrote none of them, opened the place of each finding. The refuters opened those of R1 to R25 again. A script compared the quotes of all four reviews with the files.

### What each reviewer read

| Reviewer | In full | Sampled | Skipped |
| --- | --- | --- | --- |
| Astra | the foundation documents, all principle skills, most glossaries, both root configs, 7 ADRs | the other ADRs and all rule files, the domain documents, the sketch and the arena, `packages/`, `scripts/`, `evals/` | most code, tests and fixtures |
| Carbon | the foundation documents, all principle skills, all ADRs and their 33 rule files, all documents and glossaries, the sketch and the arena, most READMEs and configs, 14 scripts | package code: entry points and key files | tests of rules, fixtures, assets, most internal code |
| Opus | the foundation documents, all principle skills, 22 ADRs, both root configs, `scripts/gen-agents.ts` | the other 28 ADRs by index line, the sketch, code by search | rule files, most package documents, most code |
| Fable | the foundation documents, all principle skills, 41 ADRs, both root configs, the sketch and its coverage, two scripts | 9 ADRs, some glossaries | rule files, all package code, the three arena candidates |

Only Carbon read every ADR and rule. Nobody read the package code in full, so the leads for pass 2 are a start and not a survey.

### The second set of reviews

A GitHub Copilot session ran pass 1 of the same ticket at the same time, at the same commit, with the same four models. Its results were opened only after this review was finished. They are merged here:

- **Runs:** four reviews of the same commit in separate copies, with a different planted sentence, in `docs/product/change-this-repository.md`. All four found it. A manifest of all 3,867 paths was the same before and after the reviews. No live eval ran.
- **Coverage:** Carbon read all 50 ADRs in full. Astra sampled ten, Opus read four in full and sampled one, and Fable read three in full and sampled a few more. None read the package code in full.
- **Judge:** a separate Opus 5.5 agent opened the disputed places, and the Astra session that ran the reviews opened them again.
- **Weight:** the models are the same, so agreement between the two sets is a repetition and not four more votes. Each claim was decided at its source.
- **Overlap:** its findings on PV-01, PV-07, IA-03, IA-06, SA-01, SA-02, SA-03, SA-06, SA-07, the direction of the software architecture vision, deviations, the order of the levels, repeated checks and signatures are findings 1 to 5, 8, 9, 13 to 15, 17 and 20 to 22 here. Where both had a text, the one that names the case more exactly was kept.
- **New:** findings 23 to 31 come from it, or from the comparison with it.

## Findings

"A", "C", "O" and "F" name the reviewers. "R" points to the attempt to refute the finding, below.

### In `AGENTS.md`

**1 · The order of the levels is wrong and incomplete** (A, C, O, F; order disputed: R1)
- Where: `AGENTS.md:26-27` puts "Product documents" above "Decision records and ADRs". The principles and the guide itself have no level.
- Reason: gap and contradiction. Consequence: an agent that writes the ADR on the new config must follow `packages/markdown/docs/product/tenets-of-the-markdown-command.md:56` ("nothing merges"), a text that calls itself "not reviewed since" (line 9).
- Fix: product vision; the other visions, the principles and this guide; ADRs and decision records; product documents; code.

**2 · Any document can excuse itself from a tenet** (A, C, O, F)
- Where: `AGENTS.md:32` "Follow such a deviation and do not report it."
- Reason: gap. Consequence: an agent writes "deviation from SA-03, for speed" into a document, and the next agent has to follow it in silence.
- Fix: only an ADR on `main`, or a decision record with `verified`, can hold a deviation. An agent asks the Maintainer before it writes one and names the approval in the commit message. Nothing checks this mechanically: an ADR has no field for an approval.

**3 · Nothing says what to do when the gate enforces the lower level** (C, F)
- Where: `AGENTS.md:30` "follow the higher one". Against it, `.archgate/adrs/EVL-001-skill-eval-layout.md:26` fixes the smoke suite at `evals/harness/smoke/`.
- Reason: gap. Consequence: an agent that follows SA-03 cannot commit, and may weaken the rule to get through.
- Fix: do not choose and do not weaken the check. Stop that part, report the conflict and go on with the rest.

**4 · The signature has no meaning in any text** (A, C, O, F)
- Where: no foundation document explains `verified` or `stale_after`. `docs/vision/principles.md:13` says "Each principle is a skill", and `skills/principles/markdown-harness.config.yaml:10` forbids a skill to carry the field.
- Reason: gap. Consequence: an agent weakens an Invariant in a principle skill while `principles.md` stays signed.
- Fix: a section "Who signs". A change to what a principle demands removes the signature of `principles.md`.

**5 · The checks cost too much when read literally** (A: R14; quick checks: C, O, F)
- Where: `AGENTS.md:57` "before you trust one that passed, break what it guards", against `skills/principles/principle-verification-by-design/SKILL.md:43` "Reuse prior evidence". SA-05 names "the quick checks", and no text names the command.
- Reason: cost and unclear text. Consequence: an agent breaks unrelated checks after each edit, or runs the whole gate each time.
- Fix: name `verify quick`. Break a check once when it is new, changed or aimed at files that moved.

**6 · "No compatibility" is written nowhere** (A, C, O, F; where to write it: R23)
- Where: `skills/principles/principle-design-by-contract/SKILL.md:54` asks to preserve a guarantee until its users "explicitly accept the incompatibility".
- Reason: gap. Consequence: an agent that renames `eval` keeps an alias and writes a migration.
- Fix: one line in `AGENTS.md` that records the Maintainer's acceptance. The principle does not change.

**7 · The playbook sentence forbids what the playbook asks for** (A: R17)
- Where: `AGENTS.md:65` "do not run its steps yourself", against `skills/playbook/playbook-release/SKILL.md:24`, which lets the agent run after the Maintainer called it.
- Reason: contradiction. Consequence: an agent refuses a release that the Maintainer started by name.
- Fix: never start it alone; run it after the Maintainer has called it.

**8 · "Reports" means two things** (C, F: R6)
- Where: `AGENTS.md:61` "Reports: answer in notes", and `AGENTS.md:36`, where `reports/` holds measurements.
- Reason: unclear. Consequence: an agent files an open decision in `docs/reports/`, where nobody looks for it.
- Fix: "Answers" in `AGENTS.md`, and "task report" in PV-07 and IA-07.

### In the product vision

**9 · PV-01 does not say that the proof is written first and stays** (A, C, O, F; text decided in ticket 98)
- Where: `docs/vision/product.md:20` "decide what would prove the intended outcome".
- Reason: gap. Consequence: an agent proves its work with a script that it throws away.
- Fix: the proof is written before the implementation and stays as the Acceptance suite.

**10 · PV-02 can be used against PV-01** (A, O, F; disputed by C: R25)
- Where: `docs/vision/product.md:26` "as simple as adding a unit test", against the proof that `.archgate/adrs/EVL-002-case-identity-and-scoring.md:36` asks for.
- Reason: unclear. Consequence: an agent skips the proof that a grader can fail and cites the higher level.
- Fix: the goal holds where fixtures and graders exist, and the proof belongs to it.

**11 · PV-03 has no limit for private content** (A: R13)
- Where: `docs/vision/product.md:30` asks for tracing of every run.
- Reason: gap. Consequence: an agent attaches a trace with prompts to a public pull request.
- Fix: recorded prompts and replies leave the machine only when a person sends them. The refuter's wording was not used, because an eval export contains prompts on purpose.

**12 · Layer 4 of PV-05 mixes instructions with review** (A: R10)
- Where: `docs/vision/product.md:49` "rules and skills guide the agent, and another agent reviews its work", and line 52, "a person then switches that one off".
- Reason: unclear. Consequence: whoever switches off the review removes the instructions as well.
- Fix: layer 4 is the review by another agent against the written rules and skills. It keeps its name "Prose" from the source of the ladder.

**13 · PV-07 does not say what happens to dependent work** (C: R18)
- Where: `docs/vision/product.md:64` "waits for the next round", against `.archgate/adrs/HCODE-006-escalated-tech-debt.md:30` "MUST stop and escalate first".
- Reason: gap. Consequence: an agent builds all night on its own assumption and only reports it.
- Fix: work that depends on the open decision waits too, and the rest goes on.

**14 · Two words are ambiguous** (O, F: R6)
- Where: `docs/vision/product.md:58` "A maintainer" beside "The Maintainer" in line 64; `docs/vision/software-architecture.md:22` "a lease", which is also a CPU lease of the slot pool.
- Reason: unclear. Consequence: an agent in the slot pool looks for CPU leases on GitHub.
- Fix: "A project" and "ticket lease".

### In the information architecture vision

**15 · IA-03 names no areas and says "only"** (A, C, O, F; "only": R3)
- Where: `docs/vision/information-architecture.md:30` "with only the documents of that area".
- Reason: gap and contradiction with IA-01. Consequence: a subagent in the slot pool never opens the ADR that governs it.
- Fix: name the areas, point to SA-07, and name the shared context.

**16 · IA-05 covers every chat answer, and its example checks nothing** (A, C, O)
- Where: `docs/vision/information-architecture.md:42-44`. No rule of `markdown-harness.config.yaml` covers handoff documents.
- Reason: unclear. Consequence: an agent writes a file to answer a question, or trusts a check that ran over nothing.
- Fix: a direct answer is enough when nobody else relies on it. The handoff is in a governed folder.

**17 · IA-06 accepts a worse result and blocks decided renames** (A, C, O, F)
- Where: `docs/vision/information-architecture.md:48` "more often or with fewer tokens", against `docs/vision/product.md:30` "quality first".
- Reason: contradiction and cost. Consequence: a shorter index stays although agents find less, and `scripts/` cannot move before a paid run.
- Fix: more often, or as often with fewer tokens. A single rename or a decided structure does not wait.

**18 · IA-07 forgets the shared glossary** (C: R16)
- Where: `docs/vision/information-architecture.md:54` names only the glossary of the area. Its own example, "Quality Gate", is in the shared one.
- Reason: gap. Consequence: a subagent that gets the visions but not `AGENTS.md` (`docs/product/change-this-repository.md:52`) uses forbidden words.
- Fix: name both.

**19 · IA-08 covers more files than any rule** (C: R19)
- Where: `docs/vision/information-architecture.md:62` "Markdown files".
- Reason: contradiction with the configs of the skills. Consequence: an agent adds `type` to a skill, and the check fails.
- Fix: documents in knowledge folders, glossaries and `AGENTS.md`, which gets front matter with its signature.

### In the software architecture vision

**20 · The direction puts ADRs above the tenets** (A, C, O, F)
- Where: `docs/vision/software-architecture.md:12` "guide a design where no ADR decides", against `AGENTS.md:22`.
- Reason: contradiction. Consequence: an agent follows an old ADR and reports nothing.
- Fix: the tenets guide every design and every ADR.

**21 · SA-01, SA-02 and SA-03 state things that are not so** (SA-01: C, F: R8; SA-02: C, O, F: R7; SA-03 example: A, C, O, F; shared packages: C: R21)
- Where: `docs/vision/software-architecture.md:20` "that the CLI has today", while `.archgate/adrs/ARCH-001-one-binary-one-command-contract.md:74` names an exception; `docs/vision/software-architecture.md:26` "`archgate:developer` is the default agent profile", which `packages/init/src/integrations/claude-settings.pure.ts:39` sets for Claude Code only, in projects that run `init`, and not in this repository; `docs/vision/software-architecture.md:34` "everything about evals ... is in `packages/eval/`"; `docs/vision/software-architecture.md:32` "not to a technical layer", although `kernel` and `host` are such layers.
- Reason: unclear and contradiction. Consequence: an agent on Copilot cannot follow SA-02, and one that follows SA-03 moves the skill suites into the package.
- Fix: drop "that the CLI has today"; make reading the governing ADRs the duty and say that `init` sets the profile in Claude Code; say that an entry file has a plain name, as `.archgate/adrs/HMOD-002-file-classifiers-and-names.md:22` allows; use the decided example with `packages/evals/` and `evals/shared/`; name what all domains share, with `packages/cli` as the entry point.

**22 · SA-06 asks code to say what IA-02 forbids** (A, C, O, F)
- Where: `docs/vision/software-architecture.md:52` "A spec and its implementation say", against `.archgate/adrs/HCODE-003-comments.md:22` "MUST carry no prose comment".
- Reason: contradiction. Consequence: an agent writes a comment and the gate fails, or it says nothing and breaks SA-06.
- Fix: the spec, the ADR or the decision record says it, and the code points there.

### From the comparison with the second set

"Second" means a reviewer of the second set. Each place was opened again for this report.

**23 · PV-05 forgets that a skill can change** (second A, C)
- Where: `docs/vision/product.md:52` "or the model changes", against hancrafted/cli#85 "when the model or the skill changes".
- Reason: gap. Consequence: a job keeps its trust after its instructions were rewritten.
- Fix: name the skill as well. The judge confirmed this narrow text and refuted a longer one by Astra.

**24 · PV-04 can be read as a ban on human decisions at a Quality Gate** (second A; disputed: R12)
- Where: `docs/vision/product.md:38` "the enforcement of Quality Gates are always code", against `GLOSSARY.md:34` "A command, an agent or a person decides it."
- Reason: unclear. Consequence: an agent replaces a review by a person with a command.
- Fix: one sentence that says who decides and what code does. There is no contradiction, as R12 found, but a subagent that receives only the visions does not see the glossary.

**25 · Skills have no level** (O, F; second A, O, F)
- Where: `AGENTS.md:24-28`. Line 51 lets IA-07 overrule a skill, and nothing does so for any other tenet.
- Reason: gap. Consequence: an installed skill asks for something that an ADR forbids, and the agent has no rule.
- Fix: the principles stand on level 2, and no other skill overrides levels 1 to 4.

**26 · Two words in `AGENTS.md` differ from the other documents** (second O, F)
- Where: `AGENTS.md:58` "when the user asks", where the rest says Maintainer; `AGENTS.md:59` "A handover", where `docs/vision/principles.md:18` and `skills/drive/GLOSSARY.md:60` say handoff.
- Reason: unclear. Consequence: an agent takes any user for the person who decides about the Claude limit.
- Fix: "the Maintainer" and "handoff".

**27 · IA-06 counts finding a document and not what follows** (second A, confirmed by its judge)
- Where: `docs/vision/information-architecture.md:48`. The first draft for finding 17 kept this gap. hancrafted/cli#50 measures the two apart.
- Reason: contradiction with PV-03. Consequence: agents open the right document, solve fewer tasks, and the change stays.
- Fix: agents also solve their tasks at least as well.

**28 · PV-01 asks for an Acceptance suite where nothing can be run** (second A)
- Where: the text that finding 9 proposes. Ticket 98 exempts a package that holds only types (AC-18).
- Reason: contradiction with the ticket. Consequence: an agent writes an empty suite for a package of types.
- Fix: such a package needs none. Nobody tried to refute this; the ticket decides it.

**29 · No shared glossary says who the Maintainer is** (O, F; second O, F; disputed: R6)
- Where: `docs/vision/product.md:64` and `AGENTS.md:30` give the Maintainer the last word. `skills/refine/GLOSSARY.md:17` defines the word more narrowly, as the person who runs the setup of that skill, and `packages/markdown/GLOSSARY.md:76` forbids it for its Operator.
- Reason: gap. Consequence: in "Only the Maintainer signs", an agent cannot look up who that is.
- Fix: an entry in the shared glossary. Both Astra sessions were against an entry, one because the texts are clear enough and one because the term is not approved. The judge was for it. The Maintainer approved the entry on 2026-12-30, and it is in `GLOSSARY.md`.

**30 · Two tickets give opposite orders** (found by the judge of the second set, confirmed by Astra)
- Where: hancrafted/cli#50, Out of Scope: nothing that the review of the repository finds "is fixed before this run is finished". Ticket 98 changes the visions now and lets #50 run "on its own".
- Reason: contradiction between tickets. Consequence: an agent stops the baseline to wait for the run, or changes the version that #50 wants to compare.
- Fix: #50 names the exact commits of its versions, and its note points to ticket 98. The Maintainer decided on 2026-12-30 to ignore #50 here: this work goes on, and no ticket was changed.

**31 · No foundation document can show a signature, and no check asks for one** (A, C, O, F; second A, C, O, F)
- Where: `AGENTS.md:1` has no front matter; `docs/vision/product.md:5`, `docs/vision/information-architecture.md:5` and `docs/vision/software-architecture.md:5` say `status: draft`; `markdown-harness.config.yaml:174-185` asks for neither `verified` nor `stale_after`. Five decision records are signed `human:han` on line 7: `docs/decision-records/0001-what-the-architecture-leaves-out.md`, `docs/decision-records/0002-platforms-with-a-release.md`, `packages/init/docs/decision-records/0001-architecture-tool-fallow.md`, `packages/slots/docs/decision-records/0001-why-the-slot-pool-works-as-it-does.md` and `packages/verify/docs/decision-records/0001-what-a-verify-run-proves.md`.
- Reason: gap against IA-08, decided in ticket 98 (AC-9 to AC-11). Consequence: an agent cannot tell a signed text from a draft, and one person has two names.
- Fix: the front matter, the rule and one name for the Maintainer. The second set holds a rule with tests. Both runs were repeated for this report in a separate copy of these drafts: 46 of the new cases failed without the rule, and all 133 cases passed with it. The signature, the rule and the five names went into the same change; the times of the five records stayed.

## Attempts to refute

Each claim that one reviewer reported alone, or that reviewers disputed, went to a model of another vendor. It worked in a new copy without the planted sentence and did not know who had made the claim.

| Claim | Made by | Refuter | Result | Evidence that decided |
| --- | --- | --- | --- | --- |
| R1 ADRs above product documents | O, F | Astra | stands in part | `AGENTS.md:36`: product documents say what holds today |
| R2 Re-run evals on a model change in place of going down | F | Astra | stands in part, not adopted | hancrafted/cli#85 already decided the strict reading: a part goes back when the model changes |
| R3 IA-03 hides the ADRs | O | Astra | stands in part | the word "only" contradicts IA-01 |
| R4 Name the producer of a commit | O | Astra | refuted | the principles do not ask for it in the commit, and the handover document can hold it |
| R5 pass^3 in the example of PV-04 | O | Astra | refuted | the example is hypothetical, and `packages/eval/evals/harness/report.pure.ts:125` supports any number |
| R6 Ambiguous words | O, F | Astra | stands in part | `packages/slots/docs/product/how-the-slot-pool-works.md:27` defines another lease; no glossary entry is needed |
| R7 The profile in SA-02 | C, O, F | Astra | stands in part | `packages/init/src/integrations/claude-settings.pure.ts:39` |
| R8 "Has today" in SA-01 | C, F | Astra | stands in part | the exception alone does not disprove it, but the sentence is not needed |
| R9 Missing evidence is no pass | A | Fable | refuted | `docs/vision/principles.md:11` and PV-01 say it |
| R10 Instructions are not review | A | Fable | stands | `docs/vision/product.md:52`: instructions catch nothing |
| R11 Tests are not static analysis | C | Fable | stands in part, left to the Maintainer | `packages/verify/src/plan/plans.pure.ts:89` leaves tests out of `static`, but the name comes from the source of the ladder |
| R12 Enforcing and deciding a gate | C | Fable | refuted as a contradiction; a clarification follows in finding 24 | PV-04 says "enforcement", the glossary says "decides" |
| R13 Private content in traces | A | Fable | stands in part | the default is only in a README and in code |
| R14 Break every check | A | Fable | stands in part | `principle-verification-by-design` lines 43-44 |
| R15 Reading a whole glossary costs too much | A | Fable | refuted | an agent must read the list to know which words it forbids; the long markdown glossary is the defect |
| R16 The shared glossary | C | Fable | stands | `docs/product/change-this-repository.md:52` |
| R17 The playbook sentence | A | Fable | stands in part | `AGENTS.md:69` resolves it four lines later |
| R18 Dependent work | C | Fable | stands in part | PV-07 is silent on it |
| R19 Scope of IA-08 | C | Fable | stands in part | `.archgate/adrs/HDOC-002-document-types-and-fields.md:28` |
| R20 Name the judge setting | C | Fable | refuted | `evals/README.md:67` names it, and `AGENTS.md` sends the reader there |
| R21 Shared packages in SA-03 | C | Fable | stands in part | `.archgate/adrs/ARCH-002-ports-in-kernel-adapters-in-host.md:9` |
| R22 The shell needs contracts too | C | Fable | refuted | ARCH-002 decides it, and lint enforces it |
| R23 Change the principle on contracts | A, C | Fable | refuted | its lines 55-56 already allow an explicit acceptance |
| R24 Fewer proofs for ordinary tests | C | Fable | refuted | prior evidence can be reused, and the mutation step gives it |
| R25 PV-02 | A, O, F | Carbon | stands in part | PV-01 forbids to skip the proof, and proof files are not part of a case |

The refuter of R23 also argued against a line in `AGENTS.md`, because it could read as wider than the decision. Finding 6 keeps the line, limits it to old names, paths and commands, and leaves the choice to the Maintainer.

Also not adopted:

- **A tenet on config** (A, C, O, F): ticket 98 decided that an ADR holds it. With finding 1, that ADR outranks the product document that contradicts it.
- **A tenet on compatibility** (C, F): finding 6 is enough while no other project uses the CLI.

Reviewers also made these smaller points. Nobody tried to refute them, and the proposed texts do not follow them:

- **A level for glossaries and configs** (O, F): a glossary has its own rule in IA-07, and the rule for the gate covers a config that enforces a lower level. Skills now have a rule (finding 25).
- **"Package" has a second meaning** (O): `packages/markdown/GLOSSARY.md:214` uses it for a folder under `src/packages/`. SA-07 means the folders in `packages/`. The glossary entry is a lead for pass 2.
- **"Area", "domain" and "Contexts" compete** (second F): IA-03 now says what an area is, and a domain is the subject that a package serves. The heading "Contexts" in `GLOSSARY-MAP.md:9` is a lead for pass 2.
- **SA-02 names one tool** (F): ticket 98 keeps archgate as a first-class citizen. The profile is now only what `init` sets.
- **The list of principles hides the PRIN IDs** (F): the list is generated and agents load a skill by its name. The one wrong name is a lead for pass 2.
- **Subagents read the visions twice** (C): the start hook gives them the text and `AGENTS.md` asks for the files. Reading twice costs tokens and breaks nothing; #50 measures the cost.
- **A task report must list every criterion** (C): notes are a style, and they do not shorten what `principle-make-work-recoverable` asks for.

### Where the two sets disagreed

| Question | One side | Other side | Decided by the source |
| --- | --- | --- | --- |
| Does the order of the levels change? | this set: ADRs above product documents | second set: only add the principles | `packages/markdown/docs/product/tenets-of-the-markdown-command.md:9` says "not reviewed since", and it would outrank the ADR on config. The change stays |
| Which deviation counts? | this set: an ADR on `main` or a record with `verified` | second set: one that the Maintainer approved | the same intent. The first can be seen in the repository, and the commit message names the approval |
| Keep PV-02, PV-03, PV-06 (its F and its judge were for the change), IA-01, IA-05, IA-07 and IA-08? | this set: change | second set: keep | the cited lines of findings 10, 11, 14, 16, 18 and 19 hold, and the second set gives no evidence against them. The change stays |
| Say "in Claude Code the profile is the default"? | this set: say that `init` sets it | second set: keep it, below the visions | `packages/init/src/integrations/claude-settings.pure.ts:39`. The direction above SA-02 already puts the tenets above ADRs |
| Is "Reports" for chat answers unclear? | this set: yes | merged report of the second set: no; its F and its judge: yes | `AGENTS.md:36` and `AGENTS.md:61` use one word for two things. The change stays |
| Does the sentence on playbooks change? | this set: yes | second set: keep the section | `skills/playbook/playbook-release/SKILL.md:24` lets the agent run it once the Maintainer has called it. The change stays |
| Does the opening of `AGENTS.md` change? | second F and its judge: name more than the binary | second merged report: keep | `docs/vision/product.md:12` counts skills to the product. The draft names the skills and tools and points to SA-07. `tooling/` waits until the folder exists |
| How long may names and commands break (finding 6)? | this set: while no other project uses the CLI | second set: only during this refactor | ticket 98 says "none", because this repository is the only user. Both end at some point. The Maintainer accepted the line in `AGENTS.md` with C25 on 2026-12-30 |
| Which words does "Acceptance suite" forbid? | this set: "end-to-end suite" | second set: "unit tests, smoke tests" | EVL-001 and the step `binary-smoke` use "smoke" for something else, so forbidding it would hit correct texts. The Maintainer chose "end-to-end suite" |
| Which agents need isolation (PV-08)? | this set: all that a Factory Workflow starts | second set: those that work on text from outside | the Maintainer: all that a Factory Workflow starts, by default and configurable |
| Are default stages and jobs part of the vision (C2)? | this set: accept as a direction | second set: defer | #85 leaves the defaults to another ticket. The sentence names a direction and no default. The Maintainer accepted it |

Claims of the second set that fell when their place was opened:

- **The delegation rule is wrong** (C): `docs/product/change-this-repository.md:50-54` shows that some subagents receive nothing, so the rule is right.
- **`AGENTS.md` forgets the glossaries of skills** (C): line 51 points to `GLOSSARY-MAP.md`, which lists them.
- **IA-01 names the wrong command** (F): "these indexes" are those of a domain, and `hancrafted markdown index` writes them.
- **IA-02 needs the exception for JSDoc** (O): `HCODE-003` names it with its reason, and `harness.config.json:36` lists no file for it.
- **"Principle" needs an entry because "Tenet" forbids the word** (F): the entry forbids it only as another name for a tenet.
- **HDOC-002 forbids further fields, such as `status`, on a vision** (O): its table lists the fields that a type must have, and does not forbid others.
- **"Lease" needs an entry now** (F): the example in PV-07 says that the plan for ticket leases brings the term.

## A proposal for every item

| Item | Proposal | Finding |
| --- | --- | --- |
| Product vision, Direction | change; reason: gap | candidates C2 and C3 |
| PV-01 · Engineer for proof | change; its example now shows a proof through the public interface | 9, 28 |
| PV-02 · Make evals easy to add | change | 10 |
| PV-03 · Observe every run and improve by numbers | change | 11 |
| PV-04 · Automate what pays | change; reason: gap and unclear text | 14, 24, candidate C4 |
| PV-05 · Trust is earned on a ladder | change | 12, 23 |
| PV-06 · Every feature can be consumed individually | change | 14 |
| PV-07 · Decide before the execution starts | change | 8, 13 |
| PV-08 · Enable safety layers by default, new | add; reason: gap | candidates C1 and C19 |
| PV-09 · Ship a default and keep it configurable, new | add; reason: gap | candidate C28 |
| PV-10 · Keep the path open to cloud and multi-machine runs, new | add; reason: gap | candidate C9 |
| IA-01 · Disclose progressively | change; reason: contradiction. It left out `AGENTS.md` (C) and the shared glossary, which IA-07 now asks every agent to read | 18 |
| IA-02 · Keep a single source of truth | keep | |
| IA-04 · Use descriptive names | keep | |
| IA-03 · Give each area its own context | change | 15 |
| IA-05 · Produce tangible artifacts | change | 16 |
| IA-06 · Measure how knowledge is found | change | 17, 27 |
| IA-07 · Speak the ubiquitous language | change | 8, 18 |
| IA-08 · Follow the Open Knowledge Format | change | 19 |
| IA-09 · Make navigation predictable with consistent names and layouts, new | add; reason: gap | candidate C7 |
| Software architecture vision, Direction | change | 20 |
| SA-01 · Build a hexagon | change | 14, 21 |
| SA-02 · Organise files so that archgate can govern them | change | 21 |
| SA-03 · Use domain-driven design | change | 21 |
| SA-04 · Prefer deep modules | keep | |
| SA-05 · Run verification regularly | keep | |
| SA-06 · Name the pattern and its price | change | 22 |
| SA-07 · Build every package the same way, new | add; reason: gap, decided in ticket 98 | 15 |
| SA-08 · Separate defaults from capabilities, new | add; reason: gap | candidate C28 |
| `principle-backwards-reasoning` | keep | |
| `principle-design-by-contract` | keep | 6 |
| `principle-encode-lessons-in-structure` | keep | |
| `principle-identify-seams` | keep | |
| `principle-independent-verification` | keep | |
| `principle-make-work-recoverable` | keep | |
| `principle-problem-decomposition` | keep | |
| `principle-shift-left` | keep | |
| `principle-traceability-by-design` | keep | |
| `principle-verification-by-design` | keep | |
| `AGENTS.md`, opening lines | change: name the skills and tools and point to SA-07; add front matter with the signature | 15, 31 |
| `AGENTS.md`, Read first | keep; its list is generated | |
| `AGENTS.md`, Which level wins | change | 1, 2, 3, 25 |
| `AGENTS.md`, Who signs, new | add; reason: gap | 4 |
| `AGENTS.md`, Find what governs your task | keep, against all four reviewers: they asked for `evals` instead of `eval`, one config and indexes for tooling, which are true only after the Epic. The list is generated and follows then. F also asked to drop the clause on skills, which IA-07 needs | |
| `AGENTS.md`, Work in this repository | change | 5, 6, 8, 26, candidate C29 |
| `AGENTS.md`, Playbooks | change | 7 |
| `GLOSSARY.md`, Acceptance suite, new | add; reason: gap. The Maintainer approved the term and its definition in ticket 98. The Maintainer approved the forbidden word "end-to-end suite" on 2026-12-30 | 9 |
| `GLOSSARY.md`, Maintainer, new | add; reason: gap | 29 |

hancrafted/cli#16 proposes clearer principles. It asks for a baseline eval first, so this review does not anticipate it.

## Vision candidates

They come from the open tickets and from the messages that the Maintainer typed from 27 to 29 December 2026 in the Claude sessions of this repository. The messages of 27 December held no candidate. Sessions of other projects were not read. The last column holds what the Maintainer decided. C28 and C29 come from the answers of the Maintainer on 30 December 2026.

| ID | Candidate | Source | Today | Recommendation | Decision |
| --- | --- | --- | --- | --- | --- |
| C1 | An agent runs only with its permission rules and isolation on; a host harness that cannot offer them is left out | 2026-12-29, #86 | no tenet | accept as PV-08, for agents that a Factory Workflow starts. #85 keeps Codex and Antigravity for evals without this isolation, so a tenet for every agent would contradict it | changed by the Maintainer, 2026-12-30: on by default and configurable, so that Claude Code, GitHub Copilot, Codex and Antigravity can all take part. PV-08 is rewritten; PV-09 and SA-08 are new |
| C2 | The factory brings ready stages and jobs, first for defining the work | 2026-12-29, #85 | missing; #85 leaves it to a ticket of its own, which does not exist yet | accept in the product Direction | recommendation accepted, 2026-12-30 |
| C3 | Paid quota does not go unused while work waits | 2026-12-29, #85 | missing | accept in the product Direction | recommendation accepted, 2026-12-30 |
| C4 | Use what an existing tool offers before building our own | 2026-12-29 | missing | accept in PV-04 | recommendation accepted, 2026-12-30 |
| C5 | A skill describes behaviour where an outside interface changes often, and no code fixes the calls | 2026-12-29 | missing | reject for now: SA-01 solves it with an adapter, and #85 has code write to the tracker | recommendation accepted, 2026-12-30 |
| C6 | The proof is written first and stays | 2026-12-29, #98 | half of it in PV-01 | accept, decided in #98 | recommendation accepted, 2026-12-30 |
| C7 | Every package and tooling folder is built the same way | 2026-12-29, #98, #70 | no tenet | accept as SA-07, decided in #98 | accepted, 2026-12-30, and extended to all knowledge: IA-09 is new |
| C8 | Code and not the agent concludes the next state | #85, #90, #91 | PV-04 covers job states | reject: covered | recommendation accepted, 2026-12-30 |
| C9 | Work spreads over several machines later | 2026-12-28, 2026-12-29, #85 | the glossary | reject: the Direction says that not every part exists | accepted by the Maintainer against the recommendation, 2026-12-30: PV-10 is new |
| C10 | What differs between projects is configuration | 2026-12-29, #85, #92, #93 | the product Direction | reject: covered | recommendation accepted, 2026-12-30 |
| C11 | Checks on a pull request are quick, and slow ones run at night | 2026-12-29 | SA-05, HTEST-003 | reject: an ADR holds it | recommendation accepted, 2026-12-30 |
| C12 | Each part climbs the Trust Ladder on its own | 2026-12-29, #85 | PV-05 | reject: covered | recommendation accepted, 2026-12-30 |
| C13 | A list in a document is generated | 2026-12-29, #75 | IA-02 | reject: covered | recommendation accepted, 2026-12-30 |
| C14 | A handover is a document, and the task names what to read | 2026-12-28 | IA-05, `AGENTS.md` | reject: covered | recommendation accepted, 2026-12-30 |
| C15 | A name is not generic, such as `host` | 2026-12-29 | IA-04, IA-07 | reject: covered; a lead for pass 2 | recommendation accepted, 2026-12-30 |
| C16 | Clearer rules for acceptance in the principles | #16 | the principles | leave to #16 | recommendation accepted, 2026-12-30 |
| C17 | Visions that are always read earn their tokens | #50 | IA-01 | keep the text; #50 measures it | recommendation accepted, 2026-12-30 |
| C18 | Every decision of an agent has a reason and evidence, is recorded and can be undone | #85 | `principle-traceability-by-design`, `principle-make-work-recoverable` | reject: covered | recommendation accepted, 2026-12-30 |
| C19 | Text from outside is data and never an instruction | #85 | no tenet | accept as one sentence in PV-08. In the second set one reviewer rejected it, two left it open and the merged report recommended it | recommendation accepted, 2026-12-30 |
| C20 | A job loses its trust when its skill changes | #85, #87, #88, #89 | PV-05 names only the model | accept in PV-05 | recommendation accepted, 2026-12-30 |
| C21 | Finding a principle, keeping its rules and acting on it need separate proof | #17, #18, #19, #20, #21 | EVL ADRs | reject: the design of an eval, tried on one principle | recommendation accepted, 2026-12-30 |
| C22 | Tasks and pass mark are fixed before the first run | #50 | PV-01 | reject: covered, and #50 sets its own mark | recommendation accepted, 2026-12-30 |
| C23 | Exit codes mean the same in every command | #70 | SA-07 | reject: covered, and the table belongs in ARCH-001 | recommendation accepted, 2026-12-30 |
| C24 | A skill covers only what the CLI cannot decide | #71 | PV-04, PV-06 | reject: covered by PV-04. #71 designs one skill for conflicts in setup and update | recommendation accepted, 2026-12-30, with the note that #71 is not about how a skill reaches its user |
| C25 | Inherited config, the move to `tooling/` and broken compatibility are permanent tenets | #98 | ADRs, finding 6 | reject: the first two belong in ADRs, and the third is a fact of today | recommendation accepted, 2026-12-30 |
| C26 | Policies for one command, one release or one old project | #9, #10, #11, #13, #15 | the tickets | reject: too narrow for a vision | recommendation accepted, 2026-12-30 |
| C27 | A foundation document needs a current signature | #98 | `AGENTS.md`, Who signs | reject as a tenet: the guide and the rule of AC-10 hold it | recommendation accepted, 2026-12-30 |
| C28 | We ship an opinionated default, and the solution below it stays flexible | 2026-12-30 | no tenet | accept as PV-09 for the product and SA-08 for the code. No principle: the principles say how to work together, and this says how to build | wanted by the Maintainer, 2026-12-30; wording accepted, 2026-12-30 |
| C29 | A person sees each ID with a slug | 2026-12-30 | nothing | accept in `AGENTS.md`; a skill that repeats the output rules in a long session is separate work | wanted by the Maintainer, 2026-12-30; wording accepted, 2026-12-30 |

## The name of layer 2 on the Trust Ladder

R11 found that layer 2 of PV-05 is called "Static analysis" and holds tests, which run the code. The name comes from the source that the Maintainer chose, so the draft kept it. In the review of the pull request the Maintainer renamed the layer to "Static analysis and tests".

## Leads for pass 2

Nobody has confirmed these, and they are a selection: pass 2 starts again and finds its own. They are places where an ADR, a document or code seems to break a tenet that is right.

**Evals and Acceptance suites**
- `.archgate/adrs/EVL-001-skill-eval-layout.md:26`: the smoke suite is fixed at `evals/harness/smoke/` (SA-03).
- `.archgate/adrs/EVL-004-grader-contracts.md:44`: shared graders are fixed at `evals/harness/graders/` (SA-03).
- `.archgate/adrs/EVL-002-case-identity-and-scoring.md:36` and `EVL-003-fixture-claims.md:25`: is this much bookkeeping needed for each case (PV-02)?
- `packages/eval/evals/harness/promptfoo/run.ts`: runner code outside `src/`, without a marker in its name (SA-02).
- `packages/eval/evals/harness/promptfoo/judge-config.pure.ts:24`: the default judge is Claude, against the rule to use Copilot.
- `.archgate/adrs/MD-001-conformance-fixtures.md:29`: the public suite of the markdown command is run from a private test folder (PV-01).
- `skills/to-review/evals/`: a second eval runner (IA-02).
- `evals/harness/graders/` and `packages/eval/evals/harness/graders/`: two folders for shared graders (IA-02).
- `packages/eval/evals/harness/proof.ts` and `packages/eval/evals/harness/adapters/copilot.ts`: no marker in the name (SA-02).

**Config**
- `packages/markdown/docs/decision-records/0003-response-envelope-and-config-filename.md:19` and `0012-each-envelope-and-folder-config.md:18`: one config at the root, and no search from the file upwards.
- `packages/markdown/docs/product/tenets-of-the-markdown-command.md:56`: "nothing merges".
- `.archgate/adrs/HADR-004-adr-rules-files.md:35`, `packages/verify/src/facts/config.impure.ts:14` and `packages/verify/src/stamp/stamp.pure.ts:6`: `harness.config.json` by name, read from the working directory.

**Uniform packages and tooling**
- `.archgate/adrs/HDOC-001-document-folders.md:30` and `:41`: a technical package has no documents, and an empty folder is forbidden. The new ADR must say whether a listed folder may be missing.
- `.archgate/adrs/ARCH-001-one-binary-one-command-contract.md:29`: the markdown command has a structure of its own.
- `packages/markdown/src/packages/`: packages inside a package, where the others have a flat `src/` (SA-07).
- `harness.config.json:111-115`: a second gate for effects, only for the markdown command (SA-01).
- `.archgate/adrs/ARCH-003-workspace-package-graph.md:33`: the list of packages has no place for tooling folders.
- `.archgate/adrs/ARCH-004-embedded-assets-through-the-generated-manifest.md:41`: the rule names `scripts/`, so after the move it would pass over nothing.
- `harness.config.json:251`: `scripts/` is one zone with loose files.

**Safety and configurability**
- hancrafted/cli#85 lets only GitHub Copilot and Claude Code run in triage, and hancrafted/cli#86 refuses an isolated run of Codex and Antigravity. PV-08 now lets a person change the safety defaults in the project config.
- `packages/markdown/README.md:541` says that the Open Knowledge Format ships as a preset, and line 498 lists it as planned. Only presets for changelogs and ADRs exist. PV-09 wants the default that the Maintainer described.
- Shipped defaults that the code treats in a special way, against SA-08. Nobody has looked for them yet.

**Compatibility**
- `.archgate/adrs/ARCH-007-update-manifest-compatibility-promise.md:30` and `ARCH-011-update-on-older-repos.md:30`: promises to older projects.

**Signature and knowledge**
- `.archgate/adrs/HDOC-002-document-types-and-fields.md:42`: the table asks for no further field on a vision, and line 8 does not name `docs/vision/`. Both must follow, because the signature is now required.
- `scripts/subagent-context.ts:3`: the start hook removes the front matter, so a subagent does not see the signature. It also does not deliver `AGENTS.md`.
- `.archgate/adrs/HCODE-004-pointer-markers.md:27`: a marker cannot point to a decision record of a package.
- `packages/eval/GLOSSARY.md:9`: "No accepted terms yet", although the README defines several.
- `packages/markdown/GLOSSARY.md`: 570 lines, against the short entries that HDOC-004 asks for.
- `packages/markdown/GLOSSARY.md:214`: a second meaning of "Package".
- `skills/principles/principle-backwards-reasoning/SKILL.md:40`: names `PRIN01_shift-left`, which is not the name of a skill.

- `packages/init/assets/agent-docs/domain.md:20` and `packages/init/src/integrations/markdown-harness.pure.ts:13`: `init` ships the type `decision-record`, and HDOC-002 uses two others.
- `packages/markdown/GLOSSARY.md:209`: denies that the root has workspaces.
- `README.md:3`: describes only a dev harness.
- `GLOSSARY-MAP.md:9`: the heading "Contexts" for what the visions call areas and domains.

**Commands**
- `packages/verify/src/command/verify-command.impure.ts:46`: returns 1 for an unexpected error (hancrafted/cli#70).
- `packages/eval/src/index.ts:71` and `packages/slots/src/command/slot-command.impure.ts:44`: exit codes for the same ticket.

**The four leads of ticket 98, looked up at `d012cc0e`**
- Node builtins outside `host`: outside tests and their helpers, only the two files in `packages/markdown/src/packages/foundation/lib/platform/` read or write files directly. ARCH-001, line 74, names this exception.
- `host` in test helpers of `init`: seven files under `packages/init/src/**/testing/` import it. `harness.config.json:157` allows the folder, and `.archgate/adrs/ARCH-003-workspace-package-graph.md:28` allows only `*.test.ts` files.
- The base branch: `main` in `harness.config.json:2`, `origin/main` in `.archgate/config.json:13`, and a third copy in `docs/agents/skill-home/refine/workflow.yml:86`.
- The time budget: `harness.config.json:48` sets 10 s, and `.archgate/adrs/HTEST-003-test-lanes.md:29` names 3 s as a default. The setting is allowed, so the difference alone is no violation. `vitest.config.ts:18` has a third number, a timeout of 30 s.

**Known deviations**
- The file access of the markdown command (`ARCH-001`, line 74): its reason was the parity check. Astra, Carbon and Opus say that it counts less or is gone without compatibility; Fable says that it still holds.
- The deviations from the Open Knowledge Format in `HDOC-002`, `HDOC-003` and `HDOC-005`: the reviewers that judged them say that the reasons hold. Astra did not judge `HDOC-003`.
