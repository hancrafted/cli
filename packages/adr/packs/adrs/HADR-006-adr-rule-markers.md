---
type: adr
id: HADR-006
title: 'ADR Rule Markers'
domain: harness-adr
rules: true
files: ['.archgate/adrs/*.md', '.archgate/adrs/*.rules.ts']
paths: ['.archgate/adrs/**']
description: "Each companion rule is marked once in Decision and once in Do's and Don'ts, and every marker names a rule that the exported rule set of its rules file declares."
---

# ADR Rule Markers

## Context

A rule that no prose names is invisible to the author, and prose that names a rule that does not exist states a check that never runs. A marker on each side of the ADR ties the rule to the decision that carries it and to the action that obeys it. The back-reference `Decision N` resolves only because HADR-003 numbers the Decision anchors.

## Decision

### 1. Rule markers (📜 Rule: `adr-rule-mentions`)

1. Each companion rule MUST appear once in Decision as `(📜 Rule: <id>)` and once in Do's and Don'ts as `(Decision N, 📜 Rule: <id>)`, with N the anchor that carries it.
2. A marker MUST name a rule that the companion `.rules.ts` declares. A declared rule is a key of the exported rule set. Any other quoted text in the file MUST NOT count. An ADR with no rules file declares no rule, so any marker in it fails.
3. A marker MUST name only an archgate rule. A rule that another tool runs (HADR-004 adr-rules-files §7) MUST be named with its tool in Compliance and Enforcement, and has no marker.

## Do's and Don'ts

### Do's

1. **DO** mark each rule once in Decision and once in Do's and Don'ts. (Decision 1, 📜 Rule: `adr-rule-mentions`)
2. **DO** point the Do's and Don'ts marker at the anchor that carries the Decision marker. (Decision 1)

### Don'ts

1. **DON'T** keep a marker after you delete its rule. (Decision 1)
2. **DON'T** mark a rule twice on one side. (Decision 1)
3. **DON'T** take a quoted word in a rules file for a declared rule. (Decision 1)
4. **DON'T** keep the marker of a rule that moves from archgate to another tool. (Decision 1)

## Consequences

**Positive:**

1. **Rules and prose agree:** a missing or phantom marker fails the check.
2. **Each rule has a reason at hand:** the marker leads from the rule to the decision that carries it.

**Negative:**

1. **Ceremony:** every rule is named twice in prose.

**Risks:**

1. **A marker sits on the wrong anchor.** The rule checks that the two markers agree, not that the anchor's text matches the rule. **Mitigation:** review reads the anchor a marker sits on.
2. **Compliance names a rule of another tool that does not exist.** No check finds it. **Mitigation:** review compares the name with the tool.

## Compliance and Enforcement

**Not built yet:** the reading of the exported rule set (§1.2). The Story `lint-plugin` builds it. Until then, `adr-rule-mentions` takes each quoted key with an object behind it for a declared rule.

1. **Rule** `adr-rule-mentions` (archgate, error): every ADR in `.archgate/adrs/` against its companion `.rules.ts`.
2. **Review:** the marked anchor states what the rule checks.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HADR-003 ADR Body Shape](./HADR-003-adr-body-shape.md) — the numbered anchors a marker points at.
- [HADR-004 ADR Rules Files](./HADR-004-adr-rules-files.md)
