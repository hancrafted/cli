---
type: adr
id: HADR-004
title: 'ADR Rules Files'
domain: harness-adr
rules: true
files: ['.archgate/adrs/*.rules.ts', '.archgate/adrs/*.rules.test.ts']
paths: ['.archgate/adrs/*.rules*.ts']
description: 'What a companion rules file owes: a sibling test on the shared stand-in, a provenance tag in every message, the error tier, no imports, and the 250-line cap with one standing exception.'
---

# ADR Rules Files

## Context

A rule without a test can pass on every input and still look green. A finding that does not name its ADR sends the reader to search for it. A warning tier lets a finding through every gate. archgate blocks imports in rules files other than a few `node:` modules, so each rules file is self-contained, and a rules file that outgrows the 250-line `max-lines` cap in `.oxlintrc.json` cannot move code into a shared module. The one file that cannot fit, HCODE-003's, is a standing decision with a stated undo, not debt, because no unit of work can remove it while archgate bars imports. A test runs under the project's test runner, so it imports one shared stand-in.

## Decision

### 1. Sibling test (📜 Rule: `adr-rules-test-sibling`)

1. Every `<ID>-<slug>.rules.ts` MUST have a sibling `<ID>-<slug>.rules.test.ts` that runs each rule on a passing and a failing input.

### 2. Provenance (📜 Rule: `adr-message-provenance`)

1. Every report message MUST embed `(<ID> [<rule-key>])`.

### 3. Error tier (📜 Rule: `adr-error-tier`)

1. Every rule MUST run at the `error` tier. A finding that must not block is not a rule.

### 4. Self-contained

1. A rules file MUST NOT import another file of the project; it reads the project only through the `RuleContext` API.
2. A rule that needs a project value MUST read it from `harness.config.json` through `ctx.readJSON`.

### 5. Shared stand-in (📜 Rule: `adr-rules-test-stand-in`)

1. A rules test MUST build its `RuleContext` stand-in with `fakeRuleContext` from `../rule-context.testing`, the supporting file `adr sync` writes beside `rules.d.ts`.
2. A rules test MUST NOT carry a stand-in of its own: no `as RuleContext`, `as unknown as RuleContext` or `satisfies RuleContext`. A ctx member the shared stand-in does not simulate is added to `rule-context.testing.ts`, not to the test.

### 6. Size

1. A linted rules file MUST fit the 250-line `max-lines` cap; one that outgrows it splits its ADR in two, as HADR-006 split from HADR-003.
2. Standing exception: the pack source of `HCODE-003-comments.rules.ts` has a 600-line override. Its lexer alone fills 250 lines, rules files cannot import (§4), and archgate's `ctx.ast` comments were wrong on 45 of 1208 files.
3. When archgate allows imports in rules files, that file MUST split and the override MUST be deleted. Any other rules file MUST NOT carry one.

## Do's and Don'ts

### Do's

1. **DO** add a `.rules.test.ts` with a pass and a fail case for each rule. (Decision 1, 📜 Rule: `adr-rules-test-sibling`)
2. **DO** end every message with `(<ID> [<rule-key>])`. (Decision 2, 📜 Rule: `adr-message-provenance`)
3. **DO** leave `severity` at `error`, or omit it. (Decision 3, 📜 Rule: `adr-error-tier`)
4. **DO** copy a small helper into each rules file that needs it. (Decision 4)
5. **DO** build every `RuleContext` stand-in with `fakeRuleContext`. (Decision 5, 📜 Rule: `adr-rules-test-stand-in`)
6. **DO** split an ADR in two when its rules file outgrows 250 lines. (Decision 6)

### Don'ts

1. **DON'T** ship a rules file without its test. (Decision 1)
2. **DON'T** declare a `warning` or `info` severity. (Decision 3)
3. **DON'T** import a shared helper module into a rules file; archgate blocks it. (Decision 4)
4. **DON'T** cast an object literal to `RuleContext` in a rules test. (Decision 5)
5. **DON'T** raise `max-lines` for a rules file; split its ADR instead. (Decision 6)

## Consequences

**Positive:**

1. **Tested governance:** every rule is proven on a pass and a fail.
2. **Traceable findings:** each message names its ADR and rule.
3. **Binary gate:** a finding blocks, or the rule does not exist.

**Negative:**

1. **Duplicated helpers:** frontmatter and glob helpers repeat across rules files.
2. **One long rules file:** `HCODE-003-comments.rules.ts` may grow to 600 lines before oxlint stops it.

**Risks:**

1. **Duplicated helpers drift.** **Mitigation:** each copy has its own tests through the rule that uses it.

## Compliance and Enforcement

1. **Rules** (archgate, error): `adr-rules-test-sibling`, `adr-message-provenance`, `adr-error-tier`.
2. **archgate security scan:** rejects an import in a rules file (§4).
3. **oxlint** `max-lines` (error): every linted rules file at 250 lines, `HCODE-003-comments.rules.ts` at 600 (§6).
4. **Review:** a new `max-lines` override for a rules file in `.oxlintrc.json` is refused (§6.3).

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HADR-003 ADR Body Shape](./HADR-003-adr-body-shape.md)
- [HADR-006 ADR Rule Markers](./HADR-006-adr-rule-markers.md) — split from HADR-003 to fit the cap (§6.1).
- [HCODE-003 Comments](./HCODE-003-comments.md) — the rules file under the standing exception (§6.2).
- [HTEST-001 Test Determinism](./HTEST-001-test-determinism.md)
- [archgate rules authoring](https://cli.archgate.dev/) — the `RuleContext` API.
