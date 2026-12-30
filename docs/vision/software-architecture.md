---
type: vision
title: Software Architecture Vision
description: How code is designed here and the SA tenets for it. They guide every design and every ADR.
verified:
  - { by: human:hancrafted, at: 2026-12-30T10:18:03Z }
stale_after: 2027-02-01T00:00:00Z
---

# Software Architecture Vision

## Direction

These tenets guide every design, above all when a new ADR is written. An ADR makes a tenet concrete and, where possible, enforceable. Where an ADR contradicts a tenet, the tenet wins and the ADR is reported, unless it names a deviation that `AGENTS.md` lets stand. They describe the target, and not every folder or rule that they name exists yet: check that it is there before you rely on it. The aim is that every feature can be used, changed and checked on its own, as PV-06 consume-individually asks.

## First-class citizens

The hexagon, files that archgate can govern, and domain-driven design are first-class citizens in this architecture.

### SA-01 · Build a hexagon

Decisions are in pure functions at the core, and effects are in a thin shell around it (functional core, imperative shell). The core depends on contracts and never on a concrete tool (dependency inversion), so the parts stay loosely coupled. Together this is the hexagonal architecture.

Example: a pure function decides whether a ticket lease has expired. The shell reads the lease from GitHub or from a local folder and passes it in. The decision stays the same when the store changes.

### SA-02 · Organise files so that archgate can govern them

An ADR rule finds its files by a pattern, so a file name says what the file holds. The entry file of a package has a plain name. Below it, each file has one of the four markers in use today: `.pure` for decisions, `.impure` for effects, `.types` for contracts and `.test` for tests. An agent can propose a new file type together with the ADR that defines how to recognise and govern it.

Before an agent writes code, it reads the ADRs that govern the file. In Claude Code the agent profile `archgate:developer` does this by itself, so `hancrafted init` makes it the default.

Example: one rule for all `.pure` files forbids reading the clock. It covers every new pure file without a change to the rule.

### SA-03 · Use domain-driven design

Code, documents and words belong to the domain they serve, not to a technical layer. Each domain has its own model, and domains meet only through contracts. Each domain has a package of its own. Beside them are only the packages that all domains share: the contracts, the adapters to the outside and the entry point that puts the domains together.

Example: the runner for evals, its glossary and its Acceptance suite are in `packages/evals/`, and nothing in there imports the markdown domain. The suites for the skills of this repository are in `evals/skills/`, and the graders and fixtures that several of them use are in `evals/shared/`.

## How we decide

### SA-04 · Prefer deep modules

A module does a lot behind a small interface. Whoever uses it learns the interface and never needs to know the inside.

Example: `hancrafted markdown check` is one command. Reading the config, matching the rules and comparing the indexes stay hidden behind it.

### SA-05 · Run verification regularly

An agent checks its work after every small step and not only at the end, because a mistake is cheap to fix while the change is small.

Example: the quick checks run after each change, and the whole gate runs before the work is handed over.

### SA-06 · Name the pattern and its price

A spec, an ADR or a decision record says which known architectural pattern a design uses, how it works with what is already around it, and what it costs. Where plain code is enough, it says that instead. The code does not repeat it: a marker points to the decision where a line needs the reason.

Example: "Adapter: GitHub and the local folder share one contract. Price: every new store operation is built twice."

### SA-07 · Build every package the same way

Every package and every tooling folder follows the same structure. Commands and subcommands share one structure. An ADR defines the required folders and when each applies. Its rule enforces that structure.

Example: an agent that knows the top-level folders in `packages/slots/` knows where to look for code, documents and the Acceptance suite in a tooling folder.

### SA-08 · Separate defaults from capabilities

The factory ships opinionated defaults. The core implements capabilities independently of those defaults. Every configurable choice reaches the core as a value. A shipped default uses the same configuration mechanism available to a project. No default receives special treatment in code.

Example: the markdown command understands front matter. Which fields a document must carry is configuration, even for the conventions we ship ourselves.
