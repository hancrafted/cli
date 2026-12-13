---
type: adr
id: GEN-006
title: 'Comments'
domain: general
rules: true
files: ['{tests,tools,evals}/**/*', 'skills/*/scripts/**/*', '.archgate/adrs/*.rules*.ts']
paths: ['{tests,tools,evals}/**/*', 'skills/*/scripts/**/*', '.archgate/adrs/*.rules*.ts']
description: 'Governed code carries no prose comment, JSDoc included: a reason moves down a fixed ladder into a name, a type, a test, a pointer marker or the commit body, and only machine-read markers survive.'
---

# Comments

## Context

Agents read a comment as current truth, but nothing checks it against the code beside it. It goes stale and misleads the next session: misleading natural language in code cut LLM output prediction by 23.2% on average across 17 models (CodeCrash). Agents also copy the pattern from neighbouring files, so comments multiply.

Every comment restates or explains something a checked place can hold: a name, a type, a test, an ADR, the commit body. Four kinds of why resist names — public-API contracts, rejected alternatives, coupling warnings, cited facts — so the ban comes with a ladder and a pointer marker that says at the line that a reason exists, and where.

This record absorbed the lint-directive ban (§6) from the retired Codebase Hygiene ADR, which held it for skill scripts and repository tools alone; §6 now covers every governed file.

Existing comments were retired in one sweep; every authored code file is now governed.

## Decision

### 1. No prose comments (📜 Rule: `no-comments`)

1. Governed code MUST carry no prose comment in TS, JS or CSS: `//`, `/* */`, JSDoc `/** */`, JSX `{/* */}`. Only a registered marker, bare, survives (§4).
2. Out of scope: `fixtures/`, `*.generated.*`, root config files.
3. Working comments are free until staged.
4. Every finding names the fix.

### 2. The ladder

1. A comment's information moves to the first rung that keeps it all: delete → rename or tighten a type → named constant or function → a test → a pointer marker → the commit body.
2. A longer name is a fix.

### 3. Homes for a why

1. An invariant: a test named for it.
2. A security invariant: a test or lint rule.
3. A decision: its ADR.
4. A rejected alternative: its ADR, else the commit body.
5. A timing or coupling reason: a name stating it; the rest in the commit body.
6. A change's narrative: the commit body.
7. A reason held elsewhere, visible at the line: a pointer marker.

### 4. Marker registry

1. A marker is admitted only if a gate tool reads it; nothing may follow it.
2. The registry in Compliance and Enforcement mirrors the rule exactly.
3. No pragma is in use; one enters only by §4.1 and an amendment.

### 5. Pointer markers

1. Shape: `// <label>: <target>`, or `/* <label>: <target> */` in CSS: one target; pointers may stack.
2. Labels are closed; see Compliance and Enforcement.
3. An ADR section is `<ID> §<n>[.<m>]`: anchor n, item m.
4. Every target is checked offline; a missing or external one fails.
5. `tech-debt:` is checked for format only.

### 6. Lint directives

1. No `eslint-*` or `oxlint-*` directive comment; turn a wrong rule off in the lint config behind a `files:` glob.

### 7. When it fires

1. Commit: staged files. Pre-push and CI: the whole repo.
2. A partly staged file is checked whole.

### 8. Grader markers (📜 Rule: `grader-body-markers`)

1. A code grader's `grade.ts` MUST carry `// SETUP`, `// CHECK`, `// VERDICT` once each, in order, and no other comment.

## Do's and Don'ts

### Do's

1. **DO** rename before anything else — `fitRoomMinimumPixels`, not `fitRoomMin` plus a comment. (Decision 2)
2. **DO** turn an invariant into a test named for it. (Decision 3)
3. **DO** point at the reason when the reader must see it at the line — `// decision: ARCH-003 §2`. (Decision 5)
4. **DO** keep markers bare — `// ARRANGE`, `// @ts-expect-error`. (Decision 4)
5. **DO** write working comments freely; clear them before you stage the file. (Decision 7)
6. **DO** split a grader's `grade.ts` into `// SETUP`, `// CHECK`, `// VERDICT`, and nothing else. (Decision 8, 📜 Rule: `grader-body-markers`)

### Don'ts

1. **DON'T** write JSDoc on an export; move the contract into its type and a test. (Decision 1, 📜 Rule: `no-comments`)
2. **DON'T** put text after a marker — `// ARRANGE the inputs`, `// @ts-expect-error -- wrong on purpose`. (Decision 4)
3. **DON'T** put a URL other than this repo's issue in a pointer. (Decision 5)
4. **DON'T** suppress lint inline — `// eslint-disable-next-line`. (Decision 6)
5. **DON'T** leave a comment in an empty `catch`; remove the `try` if nothing throws, or handle the error. (Decision 1)
6. **DON'T** mark a `grade.ts` with `// ARRANGE`, `// ACT`, `// ASSERT`, or add a pointer to it. (Decision 8)

## Consequences

**Positive:**

1. **Nothing unchecked to go stale:** every surviving comment is read by a tool.
2. **Reasons in checked homes:** a test fails, a pointer breaks, a name is the code.
3. **Stale pointers fail:** a renamed ADR section turns CI red.
4. **No pattern to copy:** agents meet no comments to imitate.

**Negative:**

1. **Long reasons go dark at read time:** what fits no name survives only in the commit body.
2. **IDE hover is gone:** a contract is read from its type or test.
3. **A closed issue keeps its pointer:** `tech-debt:` stays until the fixing change removes it.
4. **A missing pointer is invisible:** nothing checks that a hazard got one.

**Risks:**

1. **A why deleted as a what.** **Mitigation:** the sweep commit lists every moved why in its body, and review checks it against the diff.
2. **A § renumbered under a pointer still resolves.** **Mitigation:** review reads the target when an ADR's Decision is renumbered.

## Compliance and Enforcement

1. **Rule** `no-comments` (archgate, error): every file in `files:` that the run changed; at commit the staged files, in `npm run verify` every file. It finds comments with its own lexer and checks the registry table against its own.
2. **Rule** `grader-body-markers` (archgate, error): every `grade.ts` under `evals/**/graders/code/<name>/`, found by its own glob, on every run; it alone reports a comment in one, and `no-comments` skips it.
3. **Lint:** a bare `@ts-expect-error` passes the lint config; any other TS directive still fails.
4. **Review:** a why deleted as a what; a § renumbered under a pointer; name quality.

### Marker registry

| Marker                                            | Read by                          |
| ------------------------------------------------- | -------------------------------- |
| `// ARRANGE`, `// ACT`, `// ASSERT`               | the Testing ADR, `test-body-aaa` |
| `// SETUP`, `// CHECK`, `// VERDICT`              | this ADR, `grader-body-markers`  |
| `// @ts-expect-error`, `{/* @ts-expect-error */}` | tsc                              |
| `/// <reference … />`                             | tsc                              |
| `// <label>: <target>`, `/* <label>: <target> */` | this ADR                         |

### Pointer labels

| Label        | Target                                             |
| ------------ | -------------------------------------------------- |
| `decision:`  | an Archgate ADR section, or a Decision record path |
| `tech-debt:` | an issue URL in this repo                          |

### Decision details

Qualifications the Decision's short form drops; each binds as part of the Decision item it names.

1. §1.2: out-of-scope files keep their reasons beside their entries.
2. §1.3: the commit gate checks staged files; pre-push and CI check every file.
3. §1.4: a finding names the comment's position and says what to do instead.
4. §2.1: delete applies when the comment restates the code; a test is one named for the invariant.
5. §2.2: names have no length cap.
6. §3.2: a security invariant is a test or a lint rule, never a pointer.
7. §3.4: a rejected alternative goes to its ADR's options, or to the commit body when too local for one.
8. §3.5: a name such as `beginMotionBeforePaint`.
9. §4.3: a pragma such as `/* @vitest-environment */` or `// #__PURE__`.
10. §5.1: the pointer sits on its own line, directly above the code.
11. §5.3: the section is a Decision anchor n, item m: a § outside the Decision section fails.
12. §5.4: an external URL fails; an outside fact goes to the commit body.
13. §5.5: the issue holds the cost.
14. §6.1: no directive in any form; the lint config entry states its reason.
15. §7.2: the staged check picks files by the index but reads the working copy, so unstaged hunks are included.
16. §8.1: the entry is `evals/**/graders/code/<name>/grade.ts`; the markers are not AAA, so it is never read as a test; elsewhere `no-comments` reports them.

**Known gaps:** name quality and a missing pointer are checked by review only.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [CodeCrash: Exposing LLM Fragility to Misleading Natural Language in Code Reasoning](https://arxiv.org/abs/2504.14119) — misleading comments degrade LLM code reasoning.
- [TypeScript 3.9 — `// @ts-expect-error` comments](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-9.html) and [Triple-Slash Directives](https://www.typescriptlang.org/docs/handbook/triple-slash-directives.html) — the markers tsc reads.
