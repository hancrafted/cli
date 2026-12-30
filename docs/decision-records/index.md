---
title: Decisions about the whole repository
description: What the architecture leaves out on purpose, which platforms get a release and which agents run isolated. Open it before you add a shared abstraction or a package, name a platform as supported or let an agent run isolated.
type: index
---

# Decisions about the whole repository

A decision about one domain is in the `docs/` folder of its package. What a rule can enforce is an [ADR](../../.archgate/index.md).

<!-- indexes:start -->

- [What the architecture leaves out](0001-what-the-architecture-leaves-out.md) - Which shared abstractions, packages and ports were considered and left out, where three parts belong, and the reason for each. Read it before you propose one of them. (type: technical-decision)
- [Platforms that hancrafted is released for](0002-platforms-with-a-release.md) - Which platforms get a binary in a release, where that binary is checked, and when a platform may be called supported. Read it before you name a platform in a document or change the release. (type: product-decision)
- [Which agents run isolated, and with which protection](0003-which-agents-run-isolated.md) - Why only Copilot and Claude can run in a throwaway copy of a repository, why their permission rules stay on, why they sign in with a limited token and not through the keychain, why one keychain service is open for Copilot, how Codex and Antigravity can triage without it, and what they still need to run isolated. Read it before you let another agent run isolated, open more of the keychain or loosen a permission. (type: technical-decision)
- [How a check is trusted](0004-how-a-check-is-trusted.md) - Why the result of an untrusted check script counts only after two runs without a refusal, a marker and an unbroken row of our own refusals in the log of macOS, which rules make silent refusals show, how many hidden attempts were tried against it, which private interfaces this rests on and what stays unseen. Read it before you change how a check runs, trust its result without a person, or remove one of its guards. (type: technical-decision)

<!-- indexes:end -->
