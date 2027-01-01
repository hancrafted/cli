---
type: adr
id: HCODE-004
title: 'Pointer Markers'
domain: harness-code
rules: true
files: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,css}', '**/*.md', 'harness.config.json', '.oxlintrc.json']
paths: ['**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs,css}']
description: 'A pointer marker (decision:, spec:, evidence:, debt:) names one in-repo target, sits directly above its code, and its target is checked offline; an external URL fails.'
---

# Pointer Markers

## Context

Some reasons cannot be a name: a decision with a rejected alternative, a cited fact. The reader still needs to know at the line that a reason exists and where it is. A pointer marker says that in one line. A link that nothing checks breaks silently when a heading is renamed or an ADR section is renumbered, so every target is resolved on every check, without network access.

## Decision

### 1. Shape

1. A pointer is `// <label>: <target>`, or `/* <label>: <target> */` in CSS, alone on its line, directly above the code it explains. Pointers MAY stack.
2. The labels are closed:

   | Label | Target |
   | --- | --- |
   | `decision:` | an ADR Decision anchor `<ADR-ID> §<n>[.<m>]`, or the path of a record in any folder `decision-records/` that the config governs |
   | `spec:` | a repo markdown heading, `<path>.md#<heading-slug>` |
   | `evidence:` | a repo file that records an outside source |
   | `debt:` | a repo file that records an accepted shortcut: its cost and what removes it |

### 2. Offline targets (📜 Rule: `pointer-targets`)

1. Every target MUST resolve in the repository: the ADR and its anchor, the file, the heading slug (GitHub style).
2. An external URL MUST fail: an outside fact enters through a repo file and `evidence:`, and a shortcut through a repo file and `debt:`, so each is judged once.
3. A blank line under a pointer MUST fail, so a pointer always names the code below it.
4. A marker behind code on the same line MUST fail.

## Do's and Don'ts

### Do's

1. **DO** write `// decision: HTEST-002 §1` above the code that applies a decision. (Decision 1)
2. **DO** record an outside source or an accepted shortcut in a repo file and point at it with `evidence:` or `debt:`. (Decision 2)
3. **DO** repoint or delete a pointer when its target moves. (Decision 2, 📜 Rule: `pointer-targets`)

### Don'ts

1. **DON'T** put a URL in a pointer. (Decision 2)
2. **DON'T** add text after the target. (Decision 1)
3. **DON'T** invent a label; the four above are the set. (Decision 1)
4. **DON'T** put a pointer behind code on the same line. (Decision 2)

## Consequences

**Positive:**

1. **Reasons stay reachable** from the line that needs them.
2. **Stale links fail:** a renamed heading or a deleted ADR section turns the check red.

**Negative:**

1. **A missing pointer is invisible:** nothing checks that a hazard got one.

**Risks:**

1. **A renumbered Decision still resolves to the wrong item.** **Mitigation:** review reads the pointers to an ADR when its Decision is renumbered.

## Compliance and Enforcement

**Not built yet:** the plugin for oxlint in a project that `hancrafted init` sets up. Approved Acceptance tests list the files that the packs install, so the Story `lint-plugin` waits for the approval of their change. Until then, the archgate rule `pointer-targets` checks the files that `sourceGlobs` in `harness.config.json` names, less the `adrExemptions` globs for this ADR. It accepts only records in `docs/decision-records/`, and it misses a marker behind code. The repository that maintains the packs runs both.

1. **Rule** `pointer-targets` (plugin for oxlint, error): every pointer in a governed file, as the settings of the plugin in `.oxlintrc.json` name them.
2. **HCODE-003** admits the pointer as a marker; this ADR judges its target.

**Exceptions:** an override in `.oxlintrc.json` with its reason and a link to the ticket that removes it, and with human approval; otherwise a separate ADR, also with human approval.

## References

- [HCODE-003 Comments](./HCODE-003-comments.md)
- [HADR-003 ADR Body Shape](./HADR-003-adr-body-shape.md) — the numbered anchors a `decision:` pointer resolves.
- [GitHub section links](https://docs.github.com/en/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax#section-links)
