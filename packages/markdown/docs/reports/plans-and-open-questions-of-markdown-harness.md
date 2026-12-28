---
title: Plans and open questions of markdown-harness
description: 'What was planned and what was still undecided when the markdown command was its own project: the horizons to 2027, four decisions that get more expensive later, and the open list. Read it before you treat one of them as new.'
type: report
date: 2026-09-22
---

# Plans and open questions of markdown-harness

## Horizons

| when             | what success looks like                                                                                                                 |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| **2026-09-15**   | A company presentation slot. `init`, `check`, `steer` demonstrable, and one document warning an agent that has never heard of this tool |
| **Oct–Nov 2026** | Three to four workshops. Participants run it on their own files and produce feedback that changes the product                           |
| **~2027-09**     | One knowledge base trusted continuously for a year without degrading                                                                    |

The twelve-month measure is deliberately not adoption. Adoption is a lagging indicator that can be
true while the thesis is false; a corpus you have relied on for a year cannot. Credibility for the
enablement work — and for its author — is the payoff, not the metric.

## Four decisions that are cheap now and expensive later

Each is cheap because the surface is small today, and expensive later because retrofitting means
re-deriving intent from code, or changing something adopters already depend on. The fourth has since
been taken; it stays here, answered, rather than being removed.

### Every constraint key needs a declared loosening direction

Tenet 10 works by diffing a config against its git base and answering _"is this looser?"_ — which
requires knowing, per key, which way loose runs. Most keys are obvious once asked (`maxLength` up is
looser, `presence: required → optional` is looser, deleting a Rule is looser). At least one is not:
**a changed `pattern` is undecidable**, because regex containment is not practically computable, so it
must flag unconditionally.

Cheap now: one property per key, on about a dozen keys. Expensive later: a detection pass that
silently misses half the keys, which is **worse than none**, because it certifies.

This also retroactively explains a choice already made — a shape-agnostic `min` would have had an
_ambiguous_ direction, so splitting it into `minLength` and `minItems` was load-bearing for a reason
nobody had written down.

### The config needs one canonical serialization

A config-authoring UI is on the roadmap, and the config diff is the human review surface tenet 10
depends on. Measured: the `yaml` document API preserves comments through a programmatic edit, but
reformats flow collections (`[a]` becomes `[ a ]`). Comment-safe is not byte-exact, and diff noise
attacks detection directly.

Cheap now: pick the formatting the tool always emits, and normalise on every write, so a UI edit and
a hand edit produce identical bytes. Expensive later: re-normalising configs adopters already have.

### The fixture corpus is declared a specification, not a test suite

This is the action tenet 4 requires, and it is a decision rather than a project: the corpus already
exists. Declaring it means its expected reports are frozen deliberately and a change to them is a
contract change.

Cheap now: a statement plus a convention. Expensive later: recovering intent from assertions written
for a different purpose.

### Selection semantics are written into the specification

Under tenet 4 the config language is public, so path selection is public behaviour. There are no
glob semantics left to write down: the selector carries no wildcard. What a reimplementation has to
hit instead is four sentences. A selector is two axes of **literal** tokens — folders and file names
— and an absent axis means every. A folder token carries a **mandatory trailing slash**, and the
corpus root is `./`. A tree token matches on **segment boundaries**, which the slash makes free:
`docs/vision/` does not reach `docs/visionary/`, the Jekyll defect in tenet 5. Every comparison is
**case-sensitive**, on every host.

That last sentence used to be a caution rather than a rule.
[`0007-selector-is-two-literal-axes.md`](../decision-records/0007-selector-is-two-literal-axes.md) records
the translation; the host-dependent case behaviour it
supersedes (retired design-ADR 0005, in git history)
is now unreachable because the builtin turns case-insensitive only inside a wildcard-bearing
segment. The behaviour is written down, and it is now chosen.

## Deliberately open

Named here so their absence reads as a choice rather than an oversight: the steering channel and
whether MCP ships; what happens when a document goes stale, as opposed to how staleness is detected;
severity tiers, which are contested rather than merely undecided; and suppression.

The report format and the config filename sat on this list until building `--query` settled both.
They are struck rather than deleted quietly:
[`0003-response-envelope-and-config-filename.md`](../decision-records/0003-response-envelope-and-config-filename.md)
records what closed them and what was rejected on the way.

**The shape of the second Module** is struck on the same terms, and for the same reason: what a
Module _is_ — one top-level config key, one `ModuleDescriptor` on a declared Module set, its own
section type in its own Package, and a Conformance tier of its own — is now decided.
The markdown zones in the root [`.fallowrc.json`](../../../../.fallowrc.json) and
the retired design-ADR 0009 (git history)
record what closed it. The projection into a vocabulary the Core owns was cut
(retired design-ADR 0008, git history). What stays open is narrower than the old sentence and belongs to whichever Module
ships second: its own config vocabulary and what it asserts about a file — not its shape, and not
whether reviewability is the aim.
