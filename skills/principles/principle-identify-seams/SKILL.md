---
name: principle-identify-seams
description: >-
  Use when choosing where to divide responsibilities, comparing possible
  handoffs, or revisiting a split that forces participants to coordinate
  internal changes. Look for shared mutable state, duplicated knowledge,
  and contracts as complex as the work itself. Choose what belongs together
  and what each side must know before specifying the contract.
user-invocable: false
---

# PRIN04_identify-seams

## Problem

A poorly placed split forces participants to coordinate changes
and understand each other's internal decisions. The resulting dependencies
limit independent execution and increase the cost of change.

## Solution

Identify seams where responsibilities can be separated through
a simple, verifiable contract. Keep knowledge and decisions local to the
responsibility that owns them.

## Invariants

1. Every declared seam identifies the responsibilities on both sides.
2. Every declared seam identifies what passes between the two sides.
3. Every declared seam references a contract that defines the handoff.

## Behaviour

1. **Cohesion.** Group work that serves the same responsibility and is
   likely to change for the same reason.
2. **Independence.** Either side can change how it works without forcing
   the other to change, provided the contract remains satisfied.
3. **Information hiding.** Each side needs to know only what the other
   promises to provide or accept.
4. **Verifiability.** A participant can verify the handoff without
   understanding the internal workings of either side.
5. **Coordination.** Prefer seams that minimise shared mutable state,
   duplicated knowledge and ongoing coordination.
6. **Simplicity.** Reconsider the seam when describing the contract
   becomes as complicated as describing the work itself.
