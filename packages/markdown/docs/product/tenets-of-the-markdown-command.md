---
title: Tenets of the markdown command
description: 'The nine rules that the markdown command keeps for its users, such as no network, first match wins and no write without a command, with the reason for each. Read it before you change what the command does.'
type: product
---

# Tenets of the markdown command

Written when the command was its own project, `markdown-harness`, and not reviewed since; the review was due in
September 2026. Where it differs from the [README](../../README.md), the README is newer.

The numbers are those of the former architecture vision. Tenets 4, 7 and 12 are in
[Tenets for building the markdown command](../decision-records/tenets-for-building-the-markdown-command.md).

## Deriving a decision from this

Run all five. A "no" on 3 or 4 is a stop, not a trade-off.

1. **Which tenet does the change rest on, and which does it strain?** Naming both is the work; a
   change that strains none is usually a change that does nothing.
2. **Does it add a dependency?** Then tenet 7's procedure applies, and the outcome is recorded, not
   assumed.
3. **Does it change the contract** — the config language, the report format, or what the fixture
   corpus asserts? Then it is a change to the portable surface (tenet 4), and the corpus must cover
   it in the same change.
4. **Does it put the tool on the consumption path, or make the check path non-hermetic?** Both are
   stops. Tenets 2 and 3 are the two the product cannot survive losing.
5. **Which record does the outcome belong in?**
   [HDOC-003](../../../../.archgate/adrs/HDOC-003-decision-records.md) decides.

## Tenets

### 1. A deterministic core, providing steering that assists the agent harness

The core never guesses: every check is a comparison a human could reproduce by hand. It does not own
governance — an agent harness has rules, permissions and hooks of its own — so this contributes
steering to governance that already exists rather than replacing it.

### 2. The file carries the signal

The tool is on the **authoring path** — steering before a write, checking after — and never required
on the **consumption path**. A reader that has never heard of this tool still sees `stale_after` when
it opens the document. A signal only visible by running our command is not a signal.

### 3. The check path is hermetic

No network, no model, no external service, no git call. The same tree in gives the same result out.
That single property is what lets one implementation be correct on a laptop with no connection and in
a pipeline, without a second code path for either.

A corpus member whose target resolves outside the root makes the verdict a function of bytes the
caller never named, so it is refused rather than read. And the cross-Module check is decided from
config text alone, so `--query` on a path that does not exist reports what `--check` reports over the
whole tree.

### 5. One config, ordered rules, first match wins, nothing merges

For any file the first matching Rule is the complete set of Constraints. Anchored in the harvested
research on both sides:

- **First-match-wins is precedented** — `parts/markdownlint-obsidian.md:185` ("first match wins, not
  last, not most-specific"), `frontmatter-linter-config.md:159`, `pathrule-precedence.md:570`.
- **The alternatives failed in production** — Jekyll ranks scopes by `new_path.length`, the byte
  length of the scope string (`frontmatter-linter-config.md:129`), and its `path_is_subpath?` is a
  bare `path.start_with?`, so a rule for `docs/log` silently captures `docs/logging/`
  (`frontmatter-linter-config.md:226-227`).

The cost is accepted and known: a single winner means every losing Rule is silent, which is precisely
why answering "what governs this path?" is a headline feature rather than a debugging aid.

### 6. Governance is opt-in by path

A fresh install reports zero violations against a corpus it has never seen. A file no Rule names is
invisible — never reported, never counted. Anchored: `"default": false` is proven prior art,
defaulted the wrong way — _"When no configuration object is passed or the optional `default` setting
is not present, all rules are enabled"_ (`parts/markdownlint-obsidian.md:547-551`). Keep the key,
flip the default. The reason is adoption: a tool that reports two hundred violations on install gets
uninstalled.

### 8. No mutation without an explicit command

`check` reports and never writes. If checking could modify files, a green result would stop meaning
_this corpus was already correct_ and start meaning _it is correct now, after I changed it_ — and
only the first is evidence. Whatever writes eventually exist, they are reached by asking.

### 9. Two ways of using it — described, not decided

One with a human present: interactive, driven by a small number of skills the user runs alongside
their own. One AFK: a scheduled run whose output is a report a human ingests as conversation later.
Both are real usage patterns. How they are built is open, and nothing here should be read as settling
it.

### 10. Detection over prevention

Nothing here can stop a person or an agent from relaxing a rule. Everything here can make the
relaxation visible. Prevention was never on offer, and a guarantee of it would be the kind that
quietly stops being true — which is the failure mode the product exists to prevent.

### 11. Integration is layered

The floor asks an agent harness for nothing but the ability to read a file. Every additional guarantee
— steering at write time, usage observation, enforcement — is an optional, host-specific layer whose
absence leaves the floor intact. This is what keeps a Claude Desktop user and a Claude Code user
inside the same product, and it is why no single integration mechanism gets to be load-bearing.
