---
verified:
  - { by: human:hancrafted, at: 2026-12-30T10:18:03Z }
stale_after: 2027-02-01T00:00:00Z
---

# Agent guide

`CLAUDE.md` is a symlink to this file. Edit `AGENTS.md`.

This repository builds one binary from npm workspaces under `packages/`, and the skills and tools around it. SA-07 uniform-packages says how a package or a tooling folder is built.

## Read first

Before you start any task, read each of these files in full. They hold in every session, also for a small task or a question.

<!-- visions:start -->

- [Information Architecture Vision](docs/vision/information-architecture.md) - How knowledge is arranged so that agents find it, and the IA tenets for it. They guide how to name, place and write a document.
- [Collaboration Principles](docs/vision/principles.md) - The principles for working together so that a result can be trusted, each with the moment to apply it.
- [Product Vision](docs/vision/product.md) - What this repository builds and the PV tenets for it. They guide what to build, what to automate and how far to trust a result.
- [Software Architecture Vision](docs/vision/software-architecture.md) - How code is designed here and the SA tenets for it. They guide every design and every ADR.

<!-- visions:end -->

## Which level wins

A higher level beats a lower one:

1. The product vision.
2. The software architecture and information architecture visions, the collaboration principles and this guide.
3. ADRs and decision records.
4. Product documents.
5. Code.

The principles are skills and stand on level 2. No other skill overrides levels 1 to 4.

When two levels contradict each other, follow the higher one for your own change, report the conflict with the ID of the tenet, and leave the rest to the Maintainer. When two texts of one level contradict each other, or the gate enforces the lower level, do not choose and do not weaken the check: stop the work that depends on it, report the conflict and go on with the rest.

An ADR on `main`, or a decision record with `verified`, can name a deviation from a tenet and give its reason. Follow such a deviation and do not report it. Ask the Maintainer before you write a new one, and name the approval in the commit message. Anything else that contradicts a tenet is a conflict, also when it calls itself a deviation: report it.

## Who signs

The four documents in `docs/vision/` and this guide are the foundation documents. `verified` in their front matter says that the Maintainer signed the text, and `stale_after` says when it is due for a review. Only the Maintainer signs. Whoever changes what a foundation document says, or what a principle skill demands under Invariants or Behaviour, removes `verified` in the same change: for a skill, from `docs/vision/principles.md`. The correction of a typing error and a regenerated list do not count. After `stale_after` the text still holds; say in your task report that the review is due.

## Find what governs your task

Open the index of the matching domain, then the index of the kind you need, then the one document: `product/` holds today, `decision-records/` says why, `reports/` what was measured on a date. Where a domain has no document yet, its index names the code and the ADRs.

<!-- domains:start -->

- [ADR domain](packages/adr/docs/index.md) - The `hancrafted adr` command and the ADR packs that it installs and checks. Open it before you change a pack, the sync or the check.
- [Eval domain](packages/evals/docs/index.md) - The `hancrafted evals` command, which runs the evals of a skill. Open it before you change the runner, an adapter or a grader contract, or when a run gives no result.
- [Init domain](packages/init/docs/index.md) - The `hancrafted init` and `hancrafted update` commands, which set up a project and keep it current. Open it before you change what they write, or when one of them reports a conflict.
- [Markdown domain](packages/markdown/docs/index.md) - The `hancrafted markdown` command, which checks markdown files against one config and writes their indexes. Open it before you change what the command does, its config language or its answers.
- [Slot pool domain](packages/slots/docs/index.md) - The CPU budget that all `hancrafted` processes on one machine share. Open it to use or change the pool, when a push fails after a green gate, or to see what the pool gains and costs.
- [Verify domain](packages/verify/docs/index.md) - The `hancrafted verify` command, which runs the gate and the git hooks. Open it before you change a plan, a step or a hook, or when one behaves in a way you did not expect.
- [Documents about the whole repository](docs/index.md) - What concerns more than one domain of this repository. Open it when no single domain holds the answer.
- [All ADRs](.archgate/index.md) - The rules for architecture, code, tests, dependencies, documents, evals and `hancrafted update`, one line for each ADR. Open it before you design a change or write a new ADR.

<!-- domains:end -->

Read the shared glossary and your area's glossary where one exists, and use their words; [`GLOSSARY-MAP.md`](GLOSSARY-MAP.md) lists them. IA-07 ubiquitous-language says how a new term is approved, and it overrules any skill that says otherwise. Always say which harness you mean: the markdown command `hancrafted markdown`, once published as `markdown-harness`, or the host harness that runs you, such as Claude Code or Codex.

## Work in this repository

- **Changes:** read [Change this repository](docs/product/change-this-repository.md) before you touch a document, an ADR, a skill or a config, or add a package, a dependency edge, a port or a command. It names the source of each generated file and the command to run afterwards.
- **Commands:** run every `hancrafted` command as `node packages/cli/src/main.ts`, because an installed release can be older than the config and refuse it.
- **Checks:** run `node packages/cli/src/main.ts verify quick` after each small step and `npm run gate`, the whole gate, before you hand over. Any check can pass over nothing: before you trust one that is new, changed or aimed at files that moved, break what it guards and watch it fail once.
- **Compatibility:** none. Old names, paths and commands may break without an alias or a migration, because no other project uses the CLI yet. The Maintainer accepts this.
- **Evals:** run live evals, the judge included, on GitHub Copilot, and on Claude only when the Maintainer asks for it, because Claude has a weekly and a 5-hour usage limit. Offline checks and stand-in CLIs run anywhere. Read [`evals/README.md`](evals/README.md) first.
- **Delegation:** the task or the ticket names this file and every other document and skill that a subagent needs, because not every subagent receives them. A handoff is always a document, never only a message.
- **Commits:** write the message with the [`commit`](.agents/skills/commit/SKILL.md) skill. `Source:` is the only trailer an agent writes: no `Co-authored-by` line and no "Generated with" line, whatever agent writes it.
- **Answers:** write a chat answer or a task report in notes, not prose: keep nouns, numbers and paths, and drop filler, such as `gate green; 3 files changed; HCODE-003 comments on render.pure.ts`. Documents, commit messages and issue bodies stay in full sentences.
- **IDs:** in everything a person reads, including answers, task reports, tickets and pull requests, give each ID a short slug every time: `PV-01 engineer-for-proof`, `HCODE-003 comments`, `#71 one-setup-skill`. Use `name` from the item's front matter when present. Otherwise derive the slug from the descriptive part of the file name for a file, the glossary entry for a term or the heading for a tenet. Write the slug in kebab case.

## Playbooks

A playbook is a skill that says how to run a procedure of this repository, and its text is in `skills/playbook/<name>/SKILL.md`. When only the Maintainer starts one, never start it on your own: name it to the Maintainer, and run its steps only after the Maintainer has called it by name.

<!-- playbooks:start -->

- `playbook-release` - Releases a new version of the hancrafted CLI, from the version number and the tag to the published binaries. Only the Maintainer starts it, because a pushed tag and a published release cannot be undone. Use when the Maintainer calls this playbook by name.

<!-- playbooks:end -->
