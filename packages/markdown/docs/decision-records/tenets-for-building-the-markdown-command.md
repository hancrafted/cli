---
title: Tenets for building the markdown command
description: 'Why the config language, the report format and the fixtures are the contract, how a dependency is admitted, and why no Module knows another one. Read it before you add a dependency or a Module.'
type: technical-decision
status: accepted
---

# Tenets for building the markdown command

Written when the command was its own project, `markdown-harness`, and not reviewed since; the review was due in
September 2026. Where it differs from the [README](../../README.md), the README is newer.

The numbers are those of the former architecture vision. The other tenets are in
[Tenets of the markdown command](../product/tenets-of-the-markdown-command.md).

## 4. The contract is the portable artifact

The config language, the report format and the fixture corpus are the specification; the TypeScript
is one implementation of it. A reimplementation in another language is then verified against the
corpus rather than reverse-engineered from source — which is what makes "usable without Node" a
packaging problem rather than a rewrite.

## 7. Dependencies are admitted by a stated procedure, not a count

A fixed budget would be a number invented before the scope is known. The procedure, in order:

1. Prefer the standard library — check it before searching a registry.
2. **Build it** when the code is small and a defect would be **loud** (a crash, a visibly wrong
   report).
3. **Buy it** when a defect would be **silent** — a misparsed value in a trust tool is the worst
   available bug.
4. Weigh transitive count, install scripts and licence before reputation.

Popularity and recency screen candidates out; they never justify one in. This tenet is where an
archgate ADR belongs, since the count is trivially checkable and the judgment is not.

## 12. No Module knows another Module exists

A Module is a bounded context, and its relationship to the Core is conformist: it declares what it
needs of a file in the Core's vocabulary and takes that vocabulary as given, with no translation
layer of its own. It never reads another Module's config section and never imports its code, so a
contradiction between two declarations is the Core's to find — which is why it is found at all.
Whatever the shared vocabulary cannot express stays hand-writable by the Core, permanently.

Its failable form is the markdown zones in the root
[`.fallowrc.json`](../../../../.fallowrc.json).
