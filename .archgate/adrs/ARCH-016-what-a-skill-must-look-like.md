---
type: adr
id: ARCH-016
title: 'What a Skill Must Look Like'
domain: architecture
rules: true
files: ['skills/**', 'packages/*/skills/**', 'packages/evals/evals/harness/testing/skills/**']
paths: ['skills/**', 'packages/*/skills/**', 'packages/evals/evals/harness/testing/skills/**']
description: 'A SKILL.md stays under 500 lines and 5,000 tokens, links every reference file directly, passes the markdown config of its folder, and carries the shared context protocol when it keeps files for later sessions.'
---

# What a Skill Must Look Like

## Context

Agents write and edit the skills of this repository, in `skills/` and in the folder `skills/` of a package. An agent loads a whole `SKILL.md` once it decides to use the skill, so each extra line costs context in every task that uses it. The Agent Skills specification therefore advises to split a long `SKILL.md` into referenced files, and recommends fewer than 500 lines and 5,000 tokens. Claude Code also keeps only the first 5,000 tokens of a skill after it shortens a conversation, so a longer skill loses its end without a message.

Options:

1. **Advice only.** Nothing to build, but a skill that grows too long fails silently in a session.
2. **The whole specification and house rules as ADRs.** Complete, but most of it is advice that needs judgement.
3. **Only what a check can fail.** Chosen. How to write a good skill stays in a skill about writing.

## Decision

Decisions 1 to 4 also hold for the skills in packages.

### 1. Size (📜 Rule: `skill-size-budget`)

1. A `SKILL.md` MUST have at most 500 lines and at most 5,000 tokens, counted as characters divided by four.

### 2. References (📜 Rule: `skill-links-references`)

1. A `SKILL.md` MUST link each file in its `references/` folder, so that an agent reaches it in one step.

### 3. Frontmatter and sections

1. The frontmatter and the sections of a `SKILL.md` MUST pass the markdown config of its folder.

### 4. Context protocol (📜 Rule: `skill-context-protocol`)

1. A skill that keeps files for later sessions MUST declare `state: stateful` under `metadata`.
2. It MUST carry the numbered list below `Context protocol` word for word as the other stateful skills do.

## Do's and Don'ts

### Do's

1. **DO** move the detail of one branch into `references/` before a `SKILL.md` reaches the limit. (Decision 1, 📜 Rule: `skill-size-budget`)
2. **DO** link a new reference from `SKILL.md` in the change that adds it. (Decision 2, 📜 Rule: `skill-links-references`)
3. **DO** change the context protocol in all stateful skills at once. (Decision 4, 📜 Rule: `skill-context-protocol`)

### Don'ts

1. **DON'T** reach a reference only through another reference. (Decision 2)
2. **DON'T** add a rule here that needs judgement. (Decision 3)

## Consequences

**Positive:**

1. **No silent loss:** a skill that grows too long fails the gate.
2. **Cheap to load:** an agent pays for a reference only when it needs it.

**Negative:**

1. **Little room:** the largest skills are close to the token limit, so an addition there starts with a cut.

**Risks:**

1. **Characters divided by four is an estimate.** Code and other languages have more tokens for each character. **Mitigation:** the limit is a recommendation of the specification, and only what follows the first 5,000 tokens is lost.

## Compliance and Enforcement

**Not built yet:** a markdown config for the skills in `packages/init/skills/` and `packages/markdown/skills/`. The Story `package-structure` builds it. Until then, no check reads the frontmatter and the sections of these skills.

1. **Rules** (archgate, error): `skill-size-budget`, `skill-links-references` and `skill-context-protocol`, over each skill in `skills/`, in `packages/*/skills/` and in the test data of the eval harness.
2. **`npm run check:skills`:** the frontmatter and the sections.
3. **Review:** whether the content of a skill is good.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HDOC-002 Document Types and Fields](./HDOC-002-document-types-and-fields.md)
- [EVL-001 Skill Eval Layout](./EVL-001-skill-eval-layout.md)
- [Agent Skills specification, body content](https://agentskills.io/specification#body-content) — an agent loads the whole file, so split a long one.
- [Agent Skills specification, progressive disclosure](https://agentskills.io/specification#progressive-disclosure) — 500 lines and 5,000 tokens.
- [Skills in Claude Code](https://code.claude.com/docs/en/skills) — the first 5,000 tokens after a conversation is shortened.
