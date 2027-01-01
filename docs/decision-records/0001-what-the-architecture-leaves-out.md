---
title: What the architecture leaves out
description: Which shared abstractions, packages and ports were considered and left out, where three parts belong, and the reason for each. Read it before you propose one of them.
type: technical-decision
status: accepted
---

# What the architecture leaves out

## Context

Some abstractions were considered and left out, and three parts have their place for a reason. Code cannot show what is missing on purpose or why something is where it is. An agent that does not know the reason proposes the same abstraction again, which the tenets SA-04 and SA-06 do not prevent.

## Decision

**Not built yet:** the key `project.zones` and the package `config`, which reads `hancrafted.config.yaml`. The Story `one-config` builds them. Until then, `zoneGlobs` in `harness.config.json` holds the package graph, `verify` owns the schema of that file, and `init` reads it through `verify/contract`.

The following MUST NOT be added while its reason holds:

| Left out | Reason |
| --- | --- |
| A shared git port or package | The domains use different git commands, so a shared interface would be a loose union. Each domain keeps one small file for its own. |
| A port for prompts | Only `init` holds prompts, and `slot init` gets its question from there through `cli`. The tests use the runs without a prompt, so a port for one caller adds nothing. |
| An asynchronous file system port | Every caller is synchronous, and a program with one thread gains nothing. |
| A shared parser for arguments | The commands have different grammars, and `eval` hands arguments on to promptfoo. |
| Dependency injection, plugins or lazy loading of commands | One static binary bundles everything. Reconsider lazy loading when a slow start was measured. |
| A port for logs | `io.out` and `io.err` are enough. |
| A second file with the package graph | `project.zones` in `hancrafted.config.yaml` holds it. |
| The `exec:` provider of promptfoo | It drops the metadata of a row. The embedded scripts keep it. |
| A package or a gate step for `update` | It uses the planner of `init`, and ARCH-003 allows no edge to `init`. A gate must not fail because a newer binary exists on one computer. |
| A lease for a port or another single resource in the pool | Each eval run picks its own free port, so runs share nothing. |
| A process for the packs in `init` | `init` calls a function of `adr/contract`. A run of `adr sync` would be one command in the plan, and `init render` could not list its files. |
| One writer for `init` and `update` | `init` writes through `update` only with `--keep`. One writer would move the hook setup and the line-ending pass into `update` and change every new project. The price is that a project with `--keep` gets its hooks from its own `prepare` script. |
| A direct call from one domain to the command of another | The step runs as a process, so the slot pool counts each lease in one way. |
| A package for test tools | `host` exports the ports in memory for tests. |
| New numbers for existing ADRs | Every project that has the packs would have to retire its old files. |

The following MUST stay where it is while its reason holds:

| Part | Place | Reason |
| --- | --- | --- |
| Mutation | `verify` | It shares lanes, config and the kind of change with the other gates. |
| The slot pool | A package of its own | `verify` and `eval` both use it, and it must stay easy to remove. |
| The pack catalog | `adr`, not `init` | Three readers use it: `init` for a new project, `adr sync` for an upgrade, and this repository for itself. |

[ARCH-003](../../.archgate/adrs/ARCH-003-workspace-package-graph.md) stops a package or an edge that is not in its list, and oxlint keeps prompts in one folder. No rule can find the other cases, so a review checks them.

## Consequences

A proposal to add one of these starts from the known reason. The price is a list that must be corrected when a reason no longer holds.
