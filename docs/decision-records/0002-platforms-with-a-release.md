---
title: Platforms that hancrafted is released for
description: Which platforms get a binary in a release, where that binary is checked, and when a platform may be called supported. Read it before you name a platform in a document or change the release.
type: product-decision
status: accepted
verified:
  - { by: human:hancrafted, at: 2026-12-29T15:59:57Z }
---

# Platforms that hancrafted is released for

## Context

The first plan was to release for macOS and Windows, and to add a Linux binary for CI. The releases up to 0.3.3 have macOS and Linux only, while the README of `init` once named Windows as supported.

Since December 2026, [`release.yml`](../../.github/workflows/release.yml) builds a Windows binary as well, and the README has an install command for each platform. [`windows.yml`](../../.github/workflows/windows.yml) smoke-checks the Windows binary on every pull request, with stand-ins for tools such as `npm` and `npx`. [`install.yml`](../../.github/workflows/install.yml) sets up a real project on Linux and Windows. It leaves out macOS, because GitHub often has no free macOS runner.

No CI job runs the tests of this repository on Windows or macOS. The Windows jobs run with administrator rights, so they cannot show a symlink that a normal user may not create.

Options:

1. **Call Windows supported as soon as `release.yml` builds it.** A document would then promise a binary that nobody can install yet.
2. **Ask for a CI job on each platform.** The rule is simple, but macOS would depend on a runner that is often missing.
3. **Ask for a release and for one installation of it on the platform, in the Install workflow or in the check of the release playbook.** Chosen.

## Decision

1. A release has a binary for macOS on Apple silicon, Linux x64 and Windows x64, each with an install command in the README. The releases up to 0.3.3 have no Windows binary.
2. Every pull request builds the Windows binary and runs it on a Windows machine. The Install workflow installs a build of `main` on Linux and Windows every night, and the release itself after each release. On macOS, the release playbook asks the Maintainer to run the same check.
3. A document calls a platform supported only when a release contains its binary and the installation of that release has passed on the platform: in the Install workflow, or on macOS in the check of the release playbook. So Windows counts as supported from the first release after 0.3.3 that passes the Install workflow.
4. The slot pool stays off on Windows until a CI job runs its tests there, as [ARCH-005](../../.archgate/adrs/ARCH-005-machine-wide-slot-pool.md) says.

## Consequences

Users of all three platforms get the same way to install, and a change that breaks Windows shows on its pull request. The price is a red check that does not block a merge, so somebody has to look at it, and a check on macOS that depends on the Maintainer. After the first release with Windows, somebody has to change the documents that say macOS and Linux only.
