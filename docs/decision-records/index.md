---
title: Decisions about the whole repository
description: What the architecture leaves out on purpose and which platforms get a release. Open it before you add a shared abstraction or a package, or name a platform as supported.
type: index
---

# Decisions about the whole repository

A decision about one domain is in the `docs/` folder of its package. What a rule can enforce is an [ADR](../../.archgate/index.md).

<!-- indexes:start -->

- [What the architecture leaves out](0001-what-the-architecture-leaves-out.md) - Which shared abstractions, packages and ports were considered and left out, where three parts belong, and the reason for each. Read it before you propose one of them. (type: technical-decision)
- [Platforms that hancrafted is released for](0002-platforms-with-a-release.md) - Which platforms get a binary in a release, where that binary is checked, and when a platform may be called supported. Read it before you name a platform in a document or change the release. (type: product-decision)

<!-- indexes:end -->
