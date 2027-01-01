---
type: adr
id: HADR-004
title: 'ADR Rules Files'
domain: harness-adr
rules: true
files: ['.archgate/adrs/*.rules.ts', '.archgate/adrs/*.rules.test.ts']
paths: ['.archgate/adrs/*.rules*.ts']
description: 'What a companion rules file owes: a sibling test on the shared stand-in, a provenance tag in every message, the error tier, no imports, no settings, and the 250-line cap with one standing exception. Also which tool a check belongs to.'
---

# ADR Rules Files

## Context

A rule without a test can pass on every input and still look green. A finding that does not name its ADR sends the reader to search for it. A warning tier lets a finding through every gate. archgate blocks imports in rules files other than a few `node:` modules, so each rules file is self-contained, and a rules file that outgrows the 250-line `max-lines` cap in `.oxlintrc.json` cannot move code into a shared module. The one file that cannot fit, HCODE-003's, is a standing decision with a stated undo, not debt.

Because two rules cannot share code, each rule that reads a setting would carry its own copy of the same config reader. Code that many checks share belongs in a tool that allows it, so the tool of a check is a decision of its own. A trial with oxlint 1.96.0 worked with shared code and with overrides for each folder.

A test runs under the project's test runner, so it imports one shared stand-in.

## Decision

### 1. Sibling test (📜 Rule: `adr-rules-test-sibling`)

1. Every `<ID>-<slug>.rules.ts` MUST have a sibling `<ID>-<slug>.rules.test.ts` that runs each rule on a passing and a failing input.

### 2. Provenance (📜 Rule: `adr-message-provenance`)

1. Every report message MUST embed `(<ID> [<rule-key>])`.

### 3. Error tier (📜 Rule: `adr-error-tier`)

1. Every rule MUST run at the `error` tier. A finding that must not block is not a rule.

### 4. Self-contained

1. A rules file MUST NOT import another file of the project; it reads the project only through the `RuleContext` API.
2. An archgate rule MUST NOT read a setting. It MUST enforce a part of its ADR alone and bring its own values. A rule MAY read a config file as the thing that it checks.

### 5. Shared stand-in (📜 Rule: `adr-rules-test-stand-in`)

1. A rules test MUST build its `RuleContext` stand-in with `fakeRuleContext` from `../rule-context.testing`, the supporting file `adr sync` writes beside `rules.d.ts`.
2. A rules test MUST NOT carry a stand-in of its own: no `as RuleContext`, `as unknown as RuleContext` or `satisfies RuleContext`. A ctx member the shared stand-in does not simulate is added to `rule-context.testing.ts`, not to the test.

### 6. Size

1. A linted rules file MUST fit the 250-line `max-lines` cap; one that outgrows it splits its ADR in two, as HADR-006 split from HADR-003.
2. Standing exception: the pack source of `HCODE-003-comments.rules.ts` has a 600-line override. Its lexer alone fills 250 lines, rules files cannot import (§4), and archgate's `ctx.ast` comments were wrong on 45 of 1208 files.
3. When archgate allows imports in rules files, that file MUST split and the override MUST be deleted. Any other rules file MUST NOT carry one.

### 7. The tool of a check

1. The first tool of this list that fits a check MUST be used:
   1. a tool that the project already runs for this kind of work: oxlint for code, `hancrafted markdown check` for documents, fallow for imports;
   2. an archgate rule, when the rule can stand alone or when no comment in the code may switch it off;
   3. own code, only for a good reason and with the explicit approval of the Maintainer. The ADR or the tool MUST link the approval.
2. The rules for code are one plugin for oxlint, which ships with the packs.
3. These checks have the following tools:

   | ADR | Tool |
   | --- | --- |
   | HCODE-003 comments, HCODE-004 pointer-markers, HCODE-005 naming | plugin for oxlint |
   | HMOD-001 source-layout, HMOD-002 file-classifiers-and-names, HMOD-003 types-classifier, HMOD-004 pure-classifier | plugin for oxlint |
   | HTEST-001 test-determinism, HTEST-002 test-shape | plugin for oxlint |
   | HDOC-001 document-folders | `hancrafted markdown check` |
   | HDEP-002 version-ranges | archgate, for every `package.json` that git tracks, except test data in `acceptance/` |
   | HCODE-002 no-suppression-directives | archgate, because a comment could switch it off in oxlint |
   | HCODE-006 escalated-tech-debt | archgate, only in the repository that maintains the packs |

## Do's and Don'ts

### Do's

1. **DO** add a `.rules.test.ts` with a pass and a fail case for each rule. (Decision 1, 📜 Rule: `adr-rules-test-sibling`)
2. **DO** end every message with `(<ID> [<rule-key>])`. (Decision 2, 📜 Rule: `adr-message-provenance`)
3. **DO** leave `severity` at `error`, or omit it. (Decision 3, 📜 Rule: `adr-error-tier`)
4. **DO** copy a small helper into each rules file that needs it. (Decision 4)
5. **DO** build every `RuleContext` stand-in with `fakeRuleContext`. (Decision 5, 📜 Rule: `adr-rules-test-stand-in`)
6. **DO** split an ADR in two when its rules file outgrows 250 lines. (Decision 6)
7. **DO** look for a tool that the project already runs before you write an archgate rule. (Decision 7)

### Don'ts

1. **DON'T** ship a rules file without its test. (Decision 1)
2. **DON'T** declare a `warning` or `info` severity. (Decision 3)
3. **DON'T** import a shared helper module into a rules file; archgate blocks it. (Decision 4)
4. **DON'T** cast an object literal to `RuleContext` in a rules test. (Decision 5)
5. **DON'T** raise `max-lines` for a rules file; split its ADR instead. (Decision 6)
6. **DON'T** read a setting in an archgate rule. (Decision 4)
7. **DON'T** write own code for a check without the approval of the Maintainer. (Decision 7)

## Consequences

**Positive:**

1. **Tested governance:** every rule is proven on a pass and a fail.
2. **Traceable findings:** each message names its ADR and rule.
3. **Binary gate:** a finding blocks, or the rule does not exist.
4. **Shared code for code rules:** the rules of the plugin use one set of helpers.

**Negative:**

1. **Duplicated helpers:** frontmatter and glob helpers repeat across rules files.
2. **One long rules file:** `HCODE-003-comments.rules.ts` may grow to 600 lines before oxlint stops it.
3. **A young plugin layer:** oxlint calls its JavaScript plugins an alpha feature.
4. **A second tool:** a project needs oxlint for the rules for code.

**Risks:**

1. **Duplicated helpers drift.** **Mitigation:** each copy has its own tests through the rule that uses it.

## Compliance and Enforcement

**Not built yet:** the plugin for oxlint and the archgate rules without settings (§4.2, §7). The Story `lint-plugin` builds them, and it moves the rule of HCODE-006 escalated-tech-debt to a domain of the repository that maintains the packs. The Story `document-folders` moves HDOC-001 document-folders into `hancrafted markdown check`. Until then, every check in the table is an archgate rule, and some of these rules read `harness.config.json`. Two limits are not tried yet: the rule of HTEST-002 test-shape needs a second file, because it compares a test with its slow sibling, and HCODE-003 comments covers CSS, which oxlint does not read. When the Story cannot keep one of them, it MUST stop and ask.

1. **Rules** (archgate, error): `adr-rules-test-sibling`, `adr-message-provenance`, `adr-error-tier`.
2. **archgate security scan:** rejects an import in a rules file (§4).
3. **oxlint** `max-lines` (error): every linted rules file at 250 lines, `HCODE-003-comments.rules.ts` at 600 (§6).
4. **Review:** a new `max-lines` override for a rules file in `.oxlintrc.json` is refused (§6.3). So is a rule that reads a setting (§4.2), and own code without a linked approval (§7.1).

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HADR-003 ADR Body Shape](./HADR-003-adr-body-shape.md)
- [HADR-006 ADR Rule Markers](./HADR-006-adr-rule-markers.md) — split from HADR-003 to fit the cap (§6.1).
- [HCODE-003 Comments](./HCODE-003-comments.md) — the rules file under the standing exception (§6.2).
- [HTEST-001 Test Determinism](./HTEST-001-test-determinism.md)
- [HCODE-001 Lint and Format Toolchain](./HCODE-001-lint-and-format-toolchain.md) — the tools that a project already runs (§7).
- [oxlint JavaScript plugins](https://oxc.rs/docs/guide/usage/linter/js-plugins)
- [archgate rules authoring](https://cli.archgate.dev/) — the `RuleContext` API.
