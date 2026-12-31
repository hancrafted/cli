# ADR packs

`hancrafted adr` copies the shipped ADR packs into a project's `.archgate/`, links the scoped ADRs for Claude Code, keeps what the project wrote into archgate's config, and checks the project against its ADRs with the project's own archgate.

## Sub-features

- `adr-packs-list` shows each pack, whether it is required, and its ADRs.
- `adr-sync` writes the packs and the `.claude/rules/` links and reports the number of changes.
- `adr-sync-keeps-settings` keeps the project's own keys in `.archgate/config.json`.
- `adr-sync-check` reports a difference and changes nothing.
- `adr-check` runs archgate over the project and prints its report.

## How to get to it (user POV)

- `hancrafted adr packs list`.
- `hancrafted adr sync [--pack <id>]`.
- `hancrafted adr sync --check`.
- `hancrafted adr check [--base <ref>] [--output console|json]`.

## Driving it with drive.sh

Preconditions:

- A new run seeded from the case: `$D seed "$id" packages/adr/acceptance/cases/edge/sync-keeps-archgate-settings`.

- **Sync keeps settings.** Run `$D run "$id" -- adr sync`. Exit 0 and `diff packages/adr/acceptance/cases/edge/sync-keeps-archgate-settings/stdout.txt <step>/stdout.txt` is empty (`updated the pack domains in .archgate/config.json`, `adr sync: 1 change(s) (core)`). `changes.txt` changes only `./project/.archgate/config.json`, and that file equals the case's `output/.archgate/config.json`.
- **Check after sync.** Run `$D run "$id" -- adr sync --check`. Exit 0, stdout `adr sync --check: .archgate matches the packs (core)`, empty `changes.txt`.
- **Packs list.** Run `$D run "$id" -- adr packs list`. Exit 0, stdout has the headers `core (required)`, `hmod (optional)` and `evl (optional)`, each followed by its ADRs, such as `  HCODE-003  Comments`, and `changes.txt` is empty.

## Gotchas

- `adr check` runs the project's archgate from `node_modules/.bin`, then PATH. A scratch project has neither unless you install it, so expect an environment failure rather than a verdict.
- When you assert on the report of `adr check`, pass `--output json`, which prints archgate's machine format; the default is a readable report.
- The shared project `synced` gets its ADRs through `copies:` from `packages/adr/packs/`. Seeding applies them from the checkout you drive, so a change to a pack shows up in the seed.
