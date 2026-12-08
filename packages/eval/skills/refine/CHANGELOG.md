# Changelog

All notable changes to the refine skill are documented in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the skill follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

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
