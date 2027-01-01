---
title: Decisions about the whole repository
description: What the architecture leaves out on purpose, which platforms get a release, which agents run isolated and where each kind of state lives. Open it before you add a shared abstraction or a package, name a platform as supported, let an agent run isolated or store state in a new place.
type: index
---

# Decisions about the whole repository

A decision about one domain is in the `docs/` folder of its package. What a rule can enforce is an [ADR](../../.archgate/index.md).

<!-- indexes:start -->

- [What the architecture leaves out](0001-what-the-architecture-leaves-out.md) - Which shared abstractions, packages and ports were considered and left out, where three parts belong, and the reason for each. Read it before you propose one of them. (type: technical-decision)
- [Platforms that hancrafted is released for](0002-platforms-with-a-release.md) - Which platforms get a binary in a release, where that binary is checked, and when a platform may be called supported. Read it before you name a platform in a document or change the release. (type: product-decision)
- [Which agents run isolated, and with which protection](0003-which-agents-run-isolated.md) - Why only Copilot and Claude can run in a throwaway copy of a repository, why their permission rules stay on, why they sign in with a limited token and not through the keychain, why one keychain service is open for Copilot, and what Codex and Antigravity still need. Read it before you let another agent run isolated, open more of the keychain or loosen a permission. (type: technical-decision)
- [Where state lives](0004-where-state-lives.md) - Where hancrafted keeps its CPU slots, the pass stamp, the setup manifest, run records, prompts and the state of a job, who can read each of them, and what that means for a second machine. Read it before you store something new or let another machine pick up work. (type: technical-decision)

<!-- indexes:end -->
