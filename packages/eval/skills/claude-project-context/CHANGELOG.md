# Changelog

All notable changes to the claude-project-context skill are documented in this file. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the skill follows
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.1.0] - 2026-11-30

### Added

- The skill is stateful: it declares `metadata.state: stateful` and a `## Context` section with the context protocol.
- Setup writes the home `docs/claude-project-context/README.md` as the contract; `--migrate` rewrites it when the skill version differs, and a plain run warns.

### Fixed

- `--apply` names as the upload folder only the targets it wrote.
- Proposals and the starter list never include paths under `.agents/` or `.claude/`.
- A corrupt `.synced` stamp falls back to the 7-day lookback.
- `package.json` holds only `{"type":"module"}`.

## [1.0.0] - 2026-11-29

### Added

- Migrated into this repository with setup and a project config at `docs/claude-project-context/config.yml`.
