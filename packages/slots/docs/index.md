---
title: Slot pool domain
description: The CPU budget that all `hancrafted` processes on one machine share. Open it to use or change the pool, when a push fails after a green gate, or to see what the pool gains and costs.
type: index
---

# Slot pool domain

The pool is on in this repository, so your own gate runs wait for its slots. The code is in [`packages/slots`](../src).

<!-- indexes:start -->

- [Decisions about the slot pool](decision-records/index.md) - The reasons behind the rules of the slot pool that ARCH-005 has no room for. Open it before you change the size of a grant, the place of the profile or the lock.
- [What the slot pool does](product/index.md) - How the pool works, how to set it up, and how to avoid a push that fails after a long gate. Open it to use the pool or before you change its behaviour.
- [What was measured on the slot pool](reports/index.md) - Dated trials and load tests with the pool on and off. Open it for a number, for the reason behind a default, or before you claim that the pool helps.

<!-- indexes:end -->
