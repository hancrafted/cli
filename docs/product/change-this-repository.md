---
title: Change this repository
description: Which file is the source of each generated one, what to run after a change to a document, an ADR, a skill, a zone or a vision, and how the live check of the visions works.
type: product
---

# Change this repository

The gate fails when a generated file is out of date, and names the command that writes it.

| You change | Then |
| --- | --- |
| a document: add, move or describe it | run `hancrafted markdown index`, then `npm run gen:agents` |
| a vision, a principle, a playbook, a glossary or an ADR: add, remove or describe it | run `npm run gen:agents` |
| a shipped ADR | edit it in `packages/adr/packs/`, run `hancrafted adr sync`, then `npm run gen:agents` |
| `zoneGlobs` or `packageGlob` in `harness.config.json` | run `npm run gen:fallowrc` |
| an asset that the binary carries, below `packages/adr/packs/`, `packages/eval/assets/`, `packages/host/assets/`, `packages/init/assets/`, `packages/issue/assets/` or `skills/triage-ticket/references/`: add or remove it | run `npm run gen:embedded` |
| `set.json` in `evals/issue/labels/` and `evals/issue/labels-seen/`, through `scripts/label-set*.ts` | run `npm run gen:label-set` with the clones and exports that [its README](../../evals/issue/labels/README.md) names, then write the new hashes into `scripts/label-set-content.test.ts` |
| a file of the grader kit, listed in `packages/eval/evals/harness/grader-kit.json` | run `npm run gen:grader-kit`, then `npm run gen:embedded` when you added or removed it |
| a package, a dependency edge, a port or a command | read ARCH-001 to ARCH-003 first |

In this repository, `hancrafted` means `node packages/cli/src/main.ts`.

## Documents

Before you write a document, run `hancrafted markdown query <path>` for its required fields. `"governance": "invisible"` means that no rule covers the path. A new folder needs entries in `markdown-harness.config.yaml`, and a new domain also in `docsGlobs` of `harness.config.json`. HDOC-001 to HDOC-005 hold the conventions.

## Decisions

The repository records decisions in two ways, and the frontmatter `type` tells them apart.

- An ADR has `type: adr` and is in [`.archgate/adrs/`](../../.archgate/index.md). It constrains how the code is built. `npx archgate check` enforces the ADRs that have a `.rules.ts` file.
- A decision record has `type: product-decision` or `type: technical-decision` and is in the `decision-records/` folder of its domain. It says why something was decided, and no rule enforces it. A citation such as design-ADR 0012 means the record of the markdown domain whose file name starts with that number.

Create or edit an ADR with the `archgate:adr-author` skill. Decisions of this repository use the `ARCH` and `MD` domains. The ADRs of all other domains are copies of `packages/adr/packs/`, and `adr sync --check` in the gate fails a hand edit. Because this repository tracks the pack sources, `hancrafted update` leaves these copies, their `.claude/rules` links and the pack domains in `.archgate/config.json` to `adr sync`. The `HDOC` pack is `unreleased` in `packs.json`: the binary does not carry it, so only this repository, run from its own source, can name it in `adrPacks`.

Every ADR with `paths:` has a symlink in `.claude/rules/`, so Claude Code loads it when you read a file that it governs.

## Skills

The source of a skill of this repository is `skills/<name>/`, and the principles and playbooks have a folder of their own there. `.agents/skills/` and `.claude/skills/` hold only relative symlinks to those folders, so edit the source. The eval suites are in `evals/skills/<name>/`: run one from the root with `hancrafted eval <name>`. A skill that belongs to a package is in `packages/<name>/skills/`: `harness-update` in `init`, `markdown-harness` in `markdown`, and `hancrafted-setup`, which the harness tests install, in `eval`. A text that a command puts into the message of an agent and installs nowhere is a prompt and not a skill: `packages/issue/assets/prompts/triage-evidence.md` is the one of `hancrafted issue triage` for evidence. The command sends `skills/triage-ticket/references/label-ticket.md` in the same way, so one text serves the command and the skill. A change of a single character in it is a new version of triage: its scores and earned steps count no more.

## Gate and exemptions

`npm run gate` runs tsc, oxlint, oxfmt, fallow, knip, archgate, the document checks (`check:docs`), vitest, the binary build and the markdown parity check.

`harness.config.json` holds the values that the ADR rules read: the source globs, the package glob, the zones and their allowed edges, and any exemption. An exemption names the unit that removes it in `adrExemptionUnits`, and that unit must be open in `.audit/hancrafted-monorepo.todo.md` (HCODE-006). The audit log `.audit/hancrafted-monorepo.tsv` records why. `.fallowrc.json` is generated from the zones. List a narrower zone before a broader one, since fallow takes the first zone that matches.

## What a subagent receives

| Subagent | What it starts with |
| --- | --- |
| Claude Code `Explore` and `Plan`, and every one of GitHub Copilot except `general-purpose` | the visions and the principles, through a start hook that runs `scripts/subagent-context.ts` |
| Antigravity `browser` and `image-generator` | nothing of this repository |
| any other | `AGENTS.md`, which tells it to read the visions and the principles |

The hooks run only when the session started in the root of a trusted checkout and Node runs TypeScript. Claude Code gives a subagent only a preview of a hook text above 10,000 characters, so each file has a hook of its own. `npm run gen:agents` refuses a longer file, and a file in `docs/vision/` that a hook does not name: add a new one to `.claude/settings.json` and `.github/hooks/subagent-context.json` first.

`npm run check:visions-live -- <agent harness>...` checks this with real agents, three times each. Commit first, because an agent with an ordinary task works in a copy of the last commit. A file counts as read only when every line of its text, without the frontmatter and blank lines, reached the agent. The check does not see whether the agent read it before the work.

| Option | What it checks | Run it after a change to |
| --- | --- | --- |
| none | an agent with an ordinary task reads each file in `docs/vision/` | `AGENTS.md` or `docs/vision/` |
| `--check subagent` | a subagent received the files or reads them | the same, or the start hooks |
| `--check document` | an agent finds a fact that only one document holds | an index |

It uses paid requests, and Claude only when the user asks for it.

## Commits

The `.husky/commit-msg` hook runs the gate of the `commit` skill. It requires a Conventional Commits header, a Keep a Changelog body and a `Source:` trailer. The history is published as is.
