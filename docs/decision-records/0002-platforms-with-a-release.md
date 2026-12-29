---
title: Platforms that hancrafted is released for
description: Which platforms get a binary in a release, how far Windows is, and when a platform may be called supported. Read it before you name a platform in a document or change the release.
type: product-decision
status: accepted
verified:
  - { by: human:han, at: 2026-12-29T11:49:17Z }
---

# Platforms that hancrafted is released for

## Context

The first plan was to release for macOS and Windows, and to add a Linux binary for CI. The releases have had macOS and Linux only, while the README of `init` named Windows as supported. For a long time the code for Windows had only run on macOS with a simulated platform.

Since December 2026, [`windows.yml`](../../.github/workflows/windows.yml) builds the Windows binary on every pull request and runs it on a Windows machine. This smoke check covers `version`, `help`, `adr`, `eval`, `init`, `markdown check`, `verify all` and `slot`, with stand-ins for tools such as `npm` and `vitest`. It does not run the tests of this repository, it uses no real project, and its user has administrator rights, so it cannot show a symlink that a normal user may not create.

Options:

1. **Call Windows supported now.** The smoke check passes, but no release has a binary that a user could install.
2. **Leave Windows out and remove its code.** Less code, but work that already runs is lost.
3. **Keep Windows as the next platform, and say what is missing.** Chosen.

## Decision

1. A release has a binary for macOS on Apple silicon, for people, and one for Linux x64, for CI.
2. Windows x64 is the next platform. Every pull request builds and smoke-checks its binary, and no release contains it yet.
3. A document calls a platform supported only when a release contains its binary and a CI job has run that binary on the platform. CI runs the tests only on Linux, so a rule that asks for the tests would rule out macOS as well.
4. The slot pool stays off on Windows until a CI job runs its tests there, as [ARCH-005](../../.archgate/adrs/ARCH-005-machine-wide-slot-pool.md) says.

## Consequences

Users know what they can install, and a change that breaks Windows shows on its pull request. The price is a red check that does not block a merge, so somebody has to look at it, and code for a platform that no user has yet.
