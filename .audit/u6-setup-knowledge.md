# Setup and update knowledge

This file collects what setting up or updating a repo with `hancrafted` needed beyond the binary. Unit U6i compiles it into the `hancrafted-setup` skill. Every U6 unit appends an entry when it meets a situation, and never edits an earlier one.

## Entry shape

Each entry is a level-3 heading naming the situation, then these fields:

- **Seen in:** the repo and unit, such as `refine-dogfood, U6e`.
- **Signal:** what the binary printed or the agent observed, with the exact output line when there is one.
- **Mechanical:** yes when the binary handles it alone, no when it needs judgment.
- **What to do:** the steps that resolved it, with the commands.
- **Why:** the reason the binary cannot decide it, or the rule that decides it.

## Entries

### A file the user fixed by hand after init conflicts with a newly shipped file

- **Seen in:** refine-dogfood, U6c-4
- **Signal:** `update --check` reports `conflict unknown evals/harness/metadata.pure.ts`; the file was added by hand after the init commit.
- **Mechanical:** no
- **What to do:** compare the hand fix with the shipped file. When the shipped file covers the fix, run `hancrafted update --force=<path>`. When the hand fix must stay, run `--keep=<path>`.
- **Why:** the binary has no base for a file it never wrote, so it cannot tell a fix from an edit.

### A tool-owned config the user edited

- **Seen in:** refine-dogfood, U6c-4
- **Signal:** `conflict edited .fallowrc.json`
- **Mechanical:** no
- **What to do:** read the diff. Move the user's change to its supported home (for `.fallowrc.json`, the zones in harness.config.json, then `npm run gen:fallowrc`), then `--force=<path>`. When no supported home exists, `--keep=<path>` and record why.
- **Why:** an edited tool-owned file is never replaced silently.

### A new template key in a seeded file

- **Seen in:** U6c design Q7, operator decision 2026-12-14
- **Signal:** the update diff shows a key the template has and the seeded file lacks.
- **Mechanical:** no
- **What to do:** decide whether the repo wants the key. Add it by hand with a value that fits the repo, or run `--force=<path>` when the file is still close to the template.
- **Why:** update never adds keys to a seeded file, since it cannot tell a deleted key from a new one.

### An older repo whose saved integrations predate a module split

- **Seen in:** U6d review, assigned to U6c-5
- **Signal:** `delete file:.github/workflows/nightly.yml` on a repo whose saved integrations name `github-ci`.
- **Mechanical:** yes once U6c-5 lands, since update migrates the saved choice
- **What to do:** before U6c-5, run `--keep=.github/workflows/nightly.yml` and add `nightly` to `integrations` in harness.config.json.
- **Why:** the split turned one saved choice into two.

### A repo whose example suite still has the flat cases layout

- **Seen in:** U6e-sync review F2, unit U6e. refine-dogfood has no example suite, so `update --check` there only reports `create file:evals/skills/example/cases/example/example.json`; the flat case below was not run against an older repo.
- **Signal:** an init before this change left `evals/skills/example/cases/example.json` and `tests: file://cases/*.json` in `evals/skills/example/promptfooconfig.yaml`; the template now ships `cases/example/example.json` and `tests: file://cases/*/*.json`.
- **Mechanical:** no
- **What to do:** move the case file with `git mv evals/skills/example/cases/example.json evals/skills/example/cases/example/example.json` (make the folder first), then run `hancrafted update --check` and resolve the config line with `--force=evals/skills/example/promptfooconfig.yaml` when the file still matches the template, or edit `tests:` to `file://cases/*/*.json` and `--keep` it. A suite with other flat case files moves each one to `cases/<suite>/<suite>.json` the same way, where `<suite>` is the case's `metadata.suite`.
- **Why:** update cannot move a file the user may have edited, and the glob and the folder must change together or promptfoo finds no tests.
