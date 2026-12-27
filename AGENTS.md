# Agent guide

`CLAUDE.md` is a symlink to this file. Edit `AGENTS.md`.

This repository builds one binary from npm workspaces under `packages/`. Read [`docs/architecture/sketch.md`](docs/architecture/sketch.md) before you add a package, a dependency edge, a port or a command.

## Find what governs your task

Each line below leads to the index of one domain. That index leads to a kind of document, and the next index to the one document you need. Choose by the descriptions, and open only what your task needs.

- `product/` says what holds today: what it does, for whom, why and how to use it.
- `decision-records/` says why it was decided.
- `reports/` says what was measured or tried on a date. It can be out of date.

A domain without a line has not moved into this layout yet. Search its package and `docs/` for its documents.

<!-- domains:start -->

- [Slot pool domain](packages/slots/docs/index.md) - The CPU budget that all `hancrafted` processes on one machine share. Open it to turn the pool on, to change how gate steps wait for CPU, or to see what the pool gains and costs.

<!-- domains:end -->

### Write a document

1. Before you write or move a document, run `hancrafted markdown query <path>`. It answers with the fields that the path requires and what to put in them, also for a file that does not exist yet. The answer `"governance": "invisible"` means that no rule covers the path: choose one of the folders above, or add the folder to `markdown-harness.config.yaml`.
2. After you add, move or describe a document, run `hancrafted markdown index`. It writes the lists in each `index.md`; write everything outside the markers by hand.
3. After you change the title or description of a `packages/<domain>/docs/index.md`, run `npm run gen:agents`. It writes the lines above.

In this repository, `hancrafted` means `node packages/cli/src/main.ts`, because an installed binary can be older. HDOC-001, HDOC-002 and HDOC-003 hold the rules for folders, fields and decision records.

## Principles

Read the [collaboration principles](docs/vision/principles.md) before starting work. Apply each linked skill when its description matches the task. If the host harness cannot load a skill, read its linked `SKILL.md` directly.

## Decisions

The repository has two kinds of decision record. Check the frontmatter `type` value to tell them apart.

- An ADR has `type: adr` and lives in [`.archgate/adrs/`](.archgate/adrs/). An ADR constrains how the code is built. `npx archgate check` enforces the ADRs that have a `.rules.ts` file.
- A design-ADR has `type: design-adr` and lives in [`packages/markdown/docs/design-adr/`](packages/markdown/docs/design-adr/). A design-ADR records a product decision about the markdown command and constrains nothing.

The `EVL`, `HADR`, `HCODE`, `HDEP`, `HDOC`, `HMOD` and `HTEST` ADRs in `.archgate/adrs/` are synced copies of `packages/adr/packs/`. Do not edit them there: edit the pack, run `node packages/cli/src/main.ts adr sync`, and commit the result. `adr sync --check` in the gate fails a hand edit. This repository tracks the pack sources, so `hancrafted update` leaves these files, their `.claude/rules` links and the pack domains in `.archgate/config.json` to `adr sync` and does not record them in `.hancrafted/manifest.json`. The `HDOC` pack is marked `unreleased` in `packs.json`: `adr sync` applies it here and nowhere else. Repository decisions use the `ARCH` and `MD` domains. Create or edit an ADR with the `archgate:adr-author` skill.

Every ADR with `paths:` has a symlink in `.claude/rules/`, so Claude Code loads the ADR when you read a file it governs.

## Skills

The source of every skill is `skills/<name>/`, and the principles are in `skills/principles/<name>/`. `.agents/skills/` and `.claude/skills/` hold only relative symlinks to those folders, so edit the source. The eval suites are in `evals/skills/<name>/`: run one from the repository root with `hancrafted eval <name>`. Read [`evals/README.md`](evals/README.md) first.

`packages/eval/skills/` holds only `hancrafted-setup`, the skill the harness tests install.

## Gate

`npm run gate` runs the whole gate: tsc, oxlint, oxfmt, fallow, knip, archgate, the document checks (`check:docs`), vitest, the binary build and the markdown parity check.

Any check can pass over nothing. Before you trust a check that passed, break what it guards and watch it fail.

`harness.config.json` holds the values the ADR rules read: the source globs, the package glob, the zones and their allowed edges, and any exemption. An exemption names the unit that removes it in `adrExemptionUnits`, and that unit must be open in `.audit/hancrafted-monorepo.todo.md` (HCODE-006). The audit log `.audit/hancrafted-monorepo.tsv` records why.

`.fallowrc.json` is generated from `zoneGlobs` and `packageGlob`: change the zones in `harness.config.json`, run `npm run gen:fallowrc`, and the gate fails a hand edit. A narrower zone is listed before a broader one, since fallow takes the first zone that matches.

## Evals

Run live evals, the judge included, on GitHub Copilot by default. Run them on Claude only when the user asks for it: Claude has a weekly and a 5-hour usage limit. Offline checks and stand-in CLIs run anywhere.

## Words

Two things are called a harness. Always say which one you mean.

- The markdown command, `hancrafted markdown`, was published as `markdown-harness`.
- A host harness is the agent CLI that runs you, such as Claude Code or Codex.

The markdown glossary is [`packages/markdown/CONTEXT.md`](packages/markdown/CONTEXT.md). Read it before you name a markdown concept.

## Reporting back

Answer in notes, not prose. Keep nouns, numbers and paths, and drop filler. For example, write `gate green; 3 files changed; HCODE-003 on render.pure.ts`. Documents, commit messages and issue bodies stay in full sentences.

## Commits

Write a commit message with the [`commit`](.agents/skills/commit/SKILL.md) skill. The `.husky/commit-msg` hook runs the skill's gate, which requires a Conventional Commits header, a Keep a Changelog body and a `Source:` trailer.

`Source:` is the only trailer an agent writes: no `Co-authored-by` line and no "Generated with" line, whatever agent writes it. The history is published as is.
