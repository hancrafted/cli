---
type: vision
title: Software Architecture Vision
description: How code is designed here and the six architecture tenets (SA-01 to SA-06). Read it before you design a module or write an ADR.
status: draft
---

# Software Architecture Vision

## Direction

These tenets guide a design where no ADR decides, above all when a new ADR is written. ADRs hold the rules that can be enforced, and no ADR contradicts a tenet. The aim is that every feature can be used, changed and checked on its own, as PV-06 asks.

## First-class citizens

The hexagon, files that archgate can govern, and domain-driven design are first-class citizens in this architecture.

### SA-01 · Build a hexagon

Decisions are in pure functions at the core, and effects are in a thin shell around it (functional core, imperative shell). The core depends on contracts and never on a concrete tool (dependency inversion), so the parts stay loosely coupled. Together this is the hexagonal architecture that the CLI has today.

Example: a pure function decides whether a lease has expired. The shell reads the lease from GitHub or from a local folder and passes it in. The decision stays the same when the store changes.

### SA-02 · Organise files so that archgate can govern them

An ADR rule finds its files by a pattern, so a file name says what the file holds: `.pure` for decisions, `.impure` for effects, `.types` for contracts and `.test` for tests. `archgate:developer` is the default agent profile for code, because it reads the ADRs that apply before it writes.

Example: one rule for all `.pure` files forbids reading the clock. It covers every new pure file without a change to the rule.

### SA-03 · Design by domain

Code, documents and words belong to the domain they serve, not to a technical layer. Each domain has its own model, and domains meet only through contracts. This is domain-driven design.

Example: everything about evals, its glossary included, is in `packages/eval/`, and nothing in there imports the markdown domain.

## How we decide

### SA-04 · Prefer deep modules

A module does a lot behind a small interface. Whoever uses it learns the interface and never needs to know the inside.

Example: `hancrafted markdown check` is one command. Reading the config, matching the rules and comparing the indexes stay hidden behind it.

### SA-05 · Run verification regularly

An agent checks its work after every small step and not only at the end, because a mistake is cheap to fix while the change is small.

Example: the quick checks run after each change, and the whole gate runs before the work is handed over.

### SA-06 · Name the pattern and its price

A spec and its implementation say which known architectural pattern they use, how it works with what is already around it, and what it costs. Where plain code is enough, they say that instead.

Example: "Adapter: GitHub and the local folder share one contract. Price: every new store operation is built twice."
