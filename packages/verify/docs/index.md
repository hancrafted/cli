---
title: Verify domain
description: The `hancrafted verify` command, which runs the gate and the git hooks. Open it before you change a plan, a step or a hook, or when one behaves in a way you did not expect.
type: index
---

# Verify domain

The [README of `init`](../../init/README.md#the-verify-subcommand-local-ci-for-several-agents) explains
the plans, the hooks, the build lock and long pushes, and
[HTEST-003](../../../.archgate/adrs/HTEST-003-test-lanes.md) holds the test lanes. The code is in
[`packages/verify/src`](../src), and the steps of each plan are in [`plans.pure.ts`](../src/plan/plans.pure.ts) and in `verify.steps` of
[`hancrafted.config.yaml`](../../../hancrafted.config.yaml), where `verify.gitHooks` names the plan of each git hook. The [slot pool domain](../../slots/docs/index.md) says when a step
waits.

<!-- indexes:start -->

- [Decisions about verify](decision-records/index.md) - Why `hancrafted verify` checks what it checks and fails when it cannot be sure. Open it before you simplify a plan, a hook, the pass stamp or the build lock.

<!-- indexes:end -->
