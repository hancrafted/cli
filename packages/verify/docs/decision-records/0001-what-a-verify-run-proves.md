---
title: What a verify run proves
description: What a green hook or gate says about a commit, when a run fails because it cannot trust its result, and when it goes on in spite of an error.
type: technical-decision
status: accepted
verified:
  - { by: human:hancrafted, at: 2026-12-29T10:49:48Z }
---

# What a verify run proves

## Context

`verify` makes several choices about what it checks and what happens when it cannot be sure. The code holds them. Without the reasons, a later change could simplify one of them and lose what it protects.

## Decision

1. **A hook checks the commit and not the checkout.** It runs in a temporary worktree with exactly the committed or staged files. Only lint-staged runs in the checkout before it, because its fixes belong in the commit. A run by hand checks the working tree.
2. **A hook fails when it cannot trust its result:** when the lockfile of the commit differs from the installed packages, or when a tool that the checkout has is missing in the worktree.
3. **Coordination between runs never fails a correct commit.** A system error in the build lock and an error in a heartbeat of the slot pool do not stop the run. A request for CPU slots that finds no lease held starts whatever the outside load is. Nobody in the pool can free anything for it, so it would wait as long as that load lasts, and a gate that hangs is worse than a slow one.
4. **A pass stamp names the commit and the state of the config.** It is not written when a lockfile on disk differs from the one in the commit.
5. **Every plan that runs archgate, except `commit`, runs every ADR.** Today these are `all`, `push` and `static`. archgate has no flag for that and skips an ADR whose files did not change, so the plans name a base that never resolves. `commit` checks only what is being committed.

No rule can enforce this, because it is about behaviour. These tests do:

- [`hook-push.test.ts`](../../src/snapshot/hook-push.test.ts) and [`hook-commit.test.ts`](../../src/snapshot/hook-commit.test.ts) for the hooks
- [`stamp.test.ts`](../../src/stamp/stamp.test.ts) for the pass stamp
- [`build-lock.test.ts`](../../src/schedule/build-lock.test.ts) for the build lock
- [`grant.test.ts`](../../../slots/src/pool/grant.test.ts) for the request that finds no lease

## Consequences

A green hook means that the commit is green. The price is a temporary worktree for each hook run, and a push that fails after a change of the lockfile until the packages are installed again.
