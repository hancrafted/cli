---
title: '`--each` answers a typed `each` envelope, and each folder carries its own config'
description: 'How `--each` runs one config for each subfolder: its answer, its exit codes, when a folder fails, and which alternatives were rejected.'
type: product-decision
status: accepted
---

# `--each` answers a typed `each` envelope, and each folder carries its own config

Design-ADR 0003 made the response a union on `command`, and a run without `--each` discovers the nearest config
above each file and then resolves it. `--each <dir>` on `check` and `audit` runs the command once for
every immediate subfolder of `<dir>` that holds `hancrafted.config.yaml`, with that folder as the root and
its file as the config. The first cut answered a document with no `command` and no type in
`response-contract`, and it let the corpus pick the config. This record amends 0003 for that flag.

**Not built yet:** discover-then-resolve for a run without `--each`. The Story `nested-config` builds it. Until then,
a run without `--each` reads one config from the current directory, never from `--root`.

## Considered options

**One `CheckResponse` per folder on separate lines.** Rejected because a consumer would need to know which
lines belong together and what was skipped. One document keeps `ungoverned` beside `runs`.

**Folding the envelope into `MarkdownHarnessResponse`.** Rejected because every member of that union
carries `result`, and the termination code reads it. The each envelope carries `runs`, so it is its own
type, `EachResponse`, accepted by `serializeResponse`.

**A `present: false` answer, exit 0, for a missing `<dir>`.** Rejected because a gate that names a folder
that is not there is wrong, and a green answer would hide a typo or a deleted folder. A missing `<dir>` is a
usage error: exit 2, usage once, nothing on stdout.

**Requiring a `SKILL.md` in `--each`.** Rejected because `--each` is generic and the language has no
required-file concept: governance is opt-in by path and no file carries a requirement by existing. What
the flag can say without a skill vocabulary is that a governed folder whose config governs no file is
wrong.

## Decisions

1. **The envelope is `{ command: "each", each, runs, ungoverned }`.** `runs[n]` is `{ root, config, exit,
   response }`, and `response` is the `CheckResponse` or `AuditResponse` that folder would print alone, or
   `null` when it printed nothing. `EachResponse` and `EachRunResponse` live in `response-contract`.
2. **The exit is the worst of the runs**: 2 over 1 over 0.
3. **Only `check` and `audit` are accepted, with no path operand and no unknown flag.** `query`, `assess`,
   a name that is neither a command nor a Module, and an unknown flag exit 2 with the usage once, before
   the filesystem is read. `--root`, `--config` and `--help` also refuse beside `--each`.
4. **A missing `<dir>`, or a `<dir>` that is a file, exits 2.**
5. **A governed folder whose `check` governs no file fails.** Its run carries `governsNothing: true` and
   exit 1. This covers a folder with a config and no `SKILL.md`, and a skill written as `skill.md`, which no
   case-sensitive `fileNames` selector matches. `audit` does not apply it.
   Its stderr carries one line, `<root>: <config> governs no file (design-ADR 0012 §5); move or scope the
   config`, so the failure is not silent; the exit code and the envelope are unchanged.
6. **Each run's stderr is attributed to its folder**: every line starts with `<root>: `. A line about a fault of
   the config is the one that the call in that folder prints, and it starts with the path of the config.
7. **Discovery is one level.** A subfolder holding no config is listed in `ungoverned` and never entered,
   so `skills/group/inner/` is not run and `skills/group` appears in `ungoverned`. Nesting is not
   discovered because a folder is a unit that travels with its config, and a group is not. A subfolder with only an
   old config file, or with something at the path of its config that cannot be read, holds a config that nobody can
   apply. It is a run that cannot report, as the call in that folder is (ARCH-019 one-config §4.3).

## Known limits of the config language

- A selector cannot require that a file exists, so a folder with a `references/` file and no `SKILL.md`
  passes decision 5.
- `frontmatter: forbidden` on `folders: [references/]` was observed not to reach a file in
  `references/deep/`.
- A rule cannot compare `name` to the folder it sits in, so a `name` that differs from the folder passes.

## Consequences

1. [The tenets](../product/tenets-of-the-markdown-command.md) and 0003 stay true for every invocation without `--each`; their outputs do
   not change.
2. A caller reads `command` first and finds `each` beside the four it already knew.
