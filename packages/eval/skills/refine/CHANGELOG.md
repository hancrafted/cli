# Changelog

All notable changes to the refine skill are documented in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the skill follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Spec checks intent-line coverage before its first round and asks each uncovered line in that round, listed in the ask order before the empty sections, instead of inventing an acceptance criterion; restating an intent line covers nothing (#230).
- Triage names each finding's rubric question by number and title in the question's body and quotes the `spec.md` passage verbatim; it triages only the Review's findings, never gaps the main thread adds or suggestions beside them; the Review reports findings or "all passed", nothing else (#231).

## [0.5.0] - 2026-12-14

### Changed

- Calibration asks C2 Concerns again, even with a fresh profile, when the Source is written for someone who owns another concern or is a ticket already refined under a named concern; for a ticket already refined, C2 itself asks update or another concern.
- "recalibrate" in the Refiner's message reviews a fresh profile in full, as a stale one.
- A profile line no C question asks, such as a domain note, applies only to a Source in that domain.
- Scripts run by their path in this skill's folder, one per command, so permission rules can match them.
- Calibration shows its question heading literally, so its questions keep their C ids.
- The principles Teaching part puts the Why I ask line directly under the Recommendation.

## [0.4.0] - 2026-12-08

Breaking: `roles:` in `workflow.yml` becomes `concerns:` (Home migration renames the key on the Maintainer's yes and keeps a project's own keys), Calibration's C1 and C2 swap (workflow first, concerns second), and the `saved` keyword is removed.

### Added

- The optional fifth Phase Evolve (`references/evolve.md`, `evolve.md` in the Session, #156): it proposes profile changes and learnings from explicit observations, each saved only on the Refiner's yes, and writes one skip line when there is nothing to record. `phase.sh` names it after `published` and prints `Phase: evolve` once `evolve.md` exists.
- Default concerns `product` and `engineering` in `assets/workflow.yml`, a `verification` concern, and Home migration step 2b; `home.sh` reports `migrate` for a current-version home that still has `roles:` (#153, #154).
- A Left to implementation list in Classification, a proof layer per acceptance criterion when `verification` is owned, and numbered Epic Story breakdown rules (#154).
- A multi-pick reply example for C2.

### Changed

- Explore defaults to `/grilling`, and Explore and Spec read the glossary and decision records only when `workflow.yml` names them, and never propose changes to them (#151).
- Every intent line starts with a bolded headline, and Explore and Spec questions carry a Relevant Intent line with headlines; the question shape shows one filled example (#152).
- C1 asks the workflow and C2 the concerns; a fresh saved profile turns Calibration into a listed review that asks only C1 and what the profile lacks (#153, #155).
- The save-calibration question leaves Spec and the Learn step defers to Evolve; the human gate for saving moves to Evolve.
- Classification and Code paths test for engineering topics, not the `engineering` key.

### Removed

- The `saved` keyword and "every question is asked, also when a saved default exists" (#155).
- The /grill-with-docs recommendation in Explore and the spec step that proposed glossary terms or decision records (#151).
- The fenced Example block rules in the grilling format and "Serves intent N" (#152).

## [0.3.0] - 2026-12-08

Breaking: the home moves and its contract is renamed; Home migration moves a 0.2.0 home on the Maintainer's yes.

### Added

- Subagents and model tiers: codebase facts come only from exploration subagents; exploration runs on `light`, web research on `mid`, the Review on `top`; `models:` in `workflow.yml` maps tiers to models (default haiku, sonnet, opus), and every dispatch names its model.
- General round rules as refine defaults: one move-on keyword "approved", one decision per question with blocking questions first, `recommend on`/`off` (default on, `recommend:` in `workflow.yml`), a bare "yes" accepting only a single guess, Phase headings and closes, term explanations, ticket links, Classification through `roles:`.
- `references/intent.md`: Intent runs `interview-me` as written, shows its hypothesis and guess, parks how-questions for Explore, skips when the workflow says so, asks the ticket type last and ends with the six-line restate under `## Intent (final)`.
- Explore questions name the intent line they serve; Spec takes the Template from the workflow and the ticket type, asks route and parent first, and checks coverage per intent line before the close.
- Template map sections Workflows (signals, Intent, extra Must-haves) and Ticket types (Template path, issue type, parent rule, `Serves:`); `scripts/serves.sh` rejects a ticket type that does not serve the workflow.
- Teaching parts `tips`, `correct-me` and `principles`, selected by `teaching:` in `workflow.yml`; `tips` is the `💡 /btw` line, skipped when the harness has no side-question command.
- `language: { artifacts: <code> }` in `workflow.yml` for `spec.md`, the ticket and the Session files Spec copies from; rounds use the Session language Calibration infers; a foreign Source is quoted with a bracketed translation.
- `scripts/home.sh` prints the home's state (setup, move, migrate, conflict, user-setup, move-local, ready); `scripts/paths.sh` checks that every `workflow.yml` path resolves relative to the home and inside its `overrides/`, and that no home file points into an installed skill.

### Changed

- The home moves from `docs/refine/` to `docs/agents/skill-home/refine/`, and its contract from `README.md` to `AGENTS.md` (seed `assets/AGENTS.md`).
- All project prose lives under the home's `overrides/`; every path in `workflow.yml` resolves relative to the home; the project grilling format (`grilling_format:`) extends the default and wins only where it differs.
- Calibration asks the role (C1, from `roles:`) and the workflow (C2) first, then AI familiarity (C3); C4 offers 3–4 reading styles derived from C1–C3, best fit first, "Other" last, and asks nothing about time; C8 offers an introduction to the Session keywords. A saved profile becomes the recommendations instead of skipping the round.
- Home migration moves a 0.2.0 home, renames its contract, rewrites paths into the old home as home-relative ones, splits the Template map and adds the new keys, never changing a value the Maintainer wrote. It replaces `override: references/teaching.md` with `teaching:` only on the Maintainer's yes, and `home.sh` reports a conflict, so nothing moves, whenever the new home folder exists beside the old one.

### Removed

- The `override: references/teaching.md` Phase binding (replaced by `teaching:`) and the intent statement's five-sentence limit.

## [0.2.0] - 2026-12-08

### Added

- The default grilling format `references/grilling-format.md`: a heading per question, numbered options with `Example:` or `Preview:` blocks, a recommendation after the options, a Decided without asking list and a reply hint.
- The project override `docs/refine/grilling-format.md`, which replaces the default; a Refiner's `docs/refine/local/grilling-format.md` may only add rules.
- The Grilling format term in the glossary.

### Changed

- Calibration, Explore and Spec ask in rounds of this format; Intent keeps one question per message in the same shape.
- The Teaching reference puts the guess after the options as the recommendation, and "Why I ask" ends it.
- Setup no longer lists the grilling format in the `docs/agents/` README.

### Fixed

- Project setup confirms its writes once, gitignores `.worktrees/`, and states how Template paths resolve.
- `coverage.sh` takes extra Must-have sections; `invocable.sh` tolerates spacing in the frontmatter flag.
- Added the missing Human gates, the copy-paste prompt's return step, and the `workflow.yml` review override seed.

## [0.1.1] - 2026-12-08

### Fixed

- `coverage.sh` no longer counts a horizontal rule (`---`, `***`, `___`) as filled Must-have content, for sections and inline items alike, so Templates that end each section with a rule are checked correctly.

## [0.1.0] - 2026-12-08

### Added

- The `refine` entry point: a Source, then the Calibration, Intent, Explore and Spec Phases, each fed by a Brief and bound to a vanilla skill or a reference through the Workflow file.
- Project setup, User setup and Home migration, with the project home `docs/refine/` and the user home `docs/refine/local/`.
- Shipped Templates (`SPEC.md`, `BUG.md`), the Template map seed, the Teaching reference, the review rubric, and the `phase.sh`, `coverage.sh`, `invocable.sh` and `preflight.sh` checks.
