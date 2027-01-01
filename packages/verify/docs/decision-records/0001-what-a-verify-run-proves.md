---
title: What a verify run proves
description: What a green hook or gate says about a commit, which checks a push must run, when a run fails because it cannot trust its result, and when it goes on in spite of an error.
type: technical-decision
status: accepted
---

# What a verify run proves

## Context

`verify` makes several choices about what it checks and what happens when it cannot be sure. The code holds them. Without the reasons, a later change could simplify one of them and lose what it protects.

## Decision

**Not built yet:** the required checks of a push in points 6 to 8, the stamp as point 4 describes it, the two paths of a renamed file and the integration `typecheck`. The Story `verify-proves` builds them. Until then, a push skips a check whose tool is missing, a stamp covers the commit, the project config, `package.json`, the lockfiles and the names of the steps, but not a parent config, the content of the plan or the version of hancrafted, and the type check runs in every project that has tsc and TypeScript files.

**Not built yet:** `preflight` and `verify.gitHooks` in point 11. The Story `own-defaults` builds the first and the Story `one-config` the second. Until then, `all`, `commit` and `push` always check the checkout first.

1. **A hook checks the commit and not the checkout.** It runs in a temporary worktree with exactly the committed or staged files. Only lint-staged runs in the checkout before it, because its fixes belong in the commit. A run by hand checks the working tree.
2. **A hook fails when it cannot trust its result:** when the lockfile of the commit differs from the installed packages, or when a tool that the checkout has is missing in the worktree.
3. **Coordination between runs never fails a correct commit.** A system error in the build lock and an error in a heartbeat of the slot pool do not stop the run. A request for CPU slots that finds no lease held starts whatever the outside load is. Nobody in the pool can free anything for it, so it would wait as long as that load lasts, and a gate that hangs is worse than a slow one.
4. **A pass stamp MUST cover what decided the answer:** the commit, the resolved config with every parent, the resolved plan, the dependency inputs and the version of hancrafted. When one of them differs or cannot be read, the checks MUST run again. A stamp MUST count only when every required check ran. It is not written when a lockfile on disk differs from the one in the commit.
5. **Every plan that runs archgate, except `commit`, runs every ADR.** Today these are `all`, `push` and `static`. archgate has no flag for that and skips an ADR whose files did not change, so the plans name a base that never resolves. `commit` checks only what is being committed.
6. **A push MUST run a check for every integration that the project chose.** A missing tool MUST fail and name the integration. That is an answer of the gate, so the run ends as `answeredNo`, also when a person runs `verify push`. `evals` and `trivy` have no check before a push.
7. **A skipped check MUST NOT be reported as passed.** A check of an integration that the project did not choose still runs when its tool is there, and is skipped when not.
8. **A chosen `mutation` needs fallow.** When fallow is not installed, the push MUST fail. `verify mutation` by hand stays green then. It also stays green when fallow itself fails, and says so. With `--gate`, both end as `environmentFailed`, because nobody knows the score.
9. **The type check is the integration `typecheck`,** which a project chooses like any other. A project that chose only the markdown checks MUST be able to push TypeScript files without tsc (PV-06 consume-individually). `typecheck` adds only the check to the gate. TypeScript and `tsconfig.json` still come with every integration that needs npm packages.
10. **A renamed file MUST be judged by its old and its new path.**
11. **A plan checks the checkout first only with `preflight: true`,** as `all`, `commit` and `push` do. It demands installed hooks only when the project chose `husky` or sets `verify.gitHooks`.

No rule can enforce this, because it is about behaviour. These tests do:

- [`hook-push.test.ts`](../../src/snapshot/hook-push.test.ts) and [`hook-commit.test.ts`](../../src/snapshot/hook-commit.test.ts) for the hooks
- [`stamp.test.ts`](../../src/stamp/stamp.test.ts) for the pass stamp
- [`build-lock.test.ts`](../../src/schedule/build-lock.test.ts) for the build lock
- [`grant.test.ts`](../../../slots/src/pool/grant.test.ts) for the request that finds no lease

## Consequences

A green hook means that the commit is green, and that no check of a chosen integration is missing. The price is a temporary worktree for each hook run, and a push that fails after a change of the lockfile until the packages are installed again. A push also fails on a computer without the tool of a chosen integration.
