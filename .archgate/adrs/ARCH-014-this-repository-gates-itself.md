---
type: adr
id: ARCH-014
title: 'This Repository Gates Itself'
domain: architecture
rules: true
files: ['.husky/*', 'package.json', '.github/workflows/*.yml', 'harness.config.json']
paths: ['.husky/*', 'package.json', '.github/workflows/*.yml', 'harness.config.json']
description: 'The hooks, the gate script and CI of this repository run hancrafted from the source of the commit under test, never an installed release, and a check of this repository enters through extraVerifySteps.'
---

# This Repository Gates Itself

## Context

This repository builds the tool that checks it. Which version of the tool checks a commit decides what a green gate says about the product.

Options:

1. **An installed release.** Simple, but a release can be older than the config and refuse it, and a bug in the gate shows only after the next release.
2. **Separate scripts.** They work while the product is broken, but nobody notices that it is broken.
3. **The product from its own source.** Every commit tests it. Chosen.

## Decision

The release workflow is outside this decision.

### 1. The product checks its own commit (📜 Rule: `self-gate`)

1. `.husky/pre-commit` and `.husky/pre-push` MUST run `node packages/cli/src/main.ts verify commit --from-hook` and `verify push --from-hook`, and nothing else.
2. The script `gate` MUST be `node packages/cli/src/main.ts verify all`.
3. CI MUST run the plans `static`, `unit`, `slow`, `build` and `acceptance` with a binary that it builds from the commit under test through `ciBinary`. It MUST NOT download a release.
4. A plan MAY run in several CI jobs that share its test files. Each job MUST take its share from its place in the job matrix, so that no test file is left out.

### 2. One way in for a check (📜 Rule: `checks-enter-a-plan`)

1. A check of this repository MUST enter a plan through `extraVerifySteps` in `harness.config.json`. It MUST NOT be a step of its own in `ci.yml` or a line in a hook.
2. `.husky/commit-msg` is an exception: it checks the commit message, which no plan can see.
3. A workflow of its own MAY repeat a step of a plan on another platform.

## Do's and Don'ts

### Do's

1. **DO** start the product from `packages/cli/src/main.ts` in a hook and in the gate. (Decision 1, 📜 Rule: `self-gate`)
2. **DO** add a new check to `extraVerifySteps` and name its plans there. (Decision 2, 📜 Rule: `checks-enter-a-plan`)
3. **DO** run the failing tool directly when `verify` itself is broken, and repair it in the same commit. (Decision 1)

### Don'ts

1. **DON'T** call an installed `hancrafted` in a hook or in the gate. (Decision 1)
2. **DON'T** write a check that runs only in CI. (Decision 2)

## Consequences

**Positive:**

1. **Every commit tests the product** on a real repository.
2. **One list of checks:** a green gate on a machine and a green CI run mean the same.

**Negative:**

1. **A broken `verify` blocks every commit,** the one that repairs it included.
2. **CI builds a binary first,** before any check starts.

**Risks:**

1. **A bug makes `verify` pass everything.** **Mitigation:** its tests run as a step of the plan and fail on their own, and review breaks what a new check guards and watches it fail.

## Compliance and Enforcement

1. **Rule** `self-gate` (archgate, error): both hooks, the script `gate`, `ciBinary`, and the plans and their shares in `ci.yml`.
2. **Rule** `checks-enter-a-plan` (archgate, error): each one-line `run:` of `ci.yml` installs, builds the binary or runs a plan.
3. **Review:** what the rule does not read: scripts of several lines and steps in braces in `ci.yml`, and each other workflow. One for another platform repeats a step of a plan.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md)
- [ARCH-015 Packs Are the Source of Shipped ADRs](./ARCH-015-packs-are-the-source-of-shipped-adrs.md)
- [HTEST-003 Test Lanes](./HTEST-003-test-lanes.md)
