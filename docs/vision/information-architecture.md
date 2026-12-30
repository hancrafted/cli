---
type: vision
title: Information Architecture Vision
description: How knowledge is arranged so that agents find it, and the IA tenets for it. They guide how to name, place and write a document.
verified:
  - { by: human:hancrafted, at: 2026-12-30T10:18:03Z }
stale_after: 2027-02-01T00:00:00Z
---

# Information Architecture Vision

## Direction

Information architecture (IA) serves to maintain this repository as a knowledge base that is easy to read, easy to navigate and makes relevant context easy to discover. Names, labels, folder structure and context all work towards that, for agents and people alike. An agent is like a freelancer with amnesia: it is onboarded from zero in every session.

## Tenets

### IA-01 · Disclose progressively

An agent first sees a short description of what exists, and then opens only what its task needs. Only what every task needs is read in every session: `AGENTS.md`, the visions, the list of principles and the shared glossary.

Example: AGENTS.md leads to a domain, and the domain's index leads to one document. `hancrafted markdown index` writes these indexes, and `hancrafted markdown check` fails when one is out of date.

### IA-02 · Keep a single source of truth

Every fact has one home. Other places point to it or are generated from it.

Example: code speaks for itself, so prose comments are forbidden in it. Only markers are allowed, such as a pointer to the decision behind a line.

### IA-03 · Give each area its own context

The repository is cut into areas: each package, each tooling folder and each skill. Packages and tooling folders share one structure (SA-07 uniform-packages), so a subagent finds its way in any of them. It needs only the documents of its area and the shared context that governs its work, such as the visions, the shared glossary and the ADRs that apply.

Example: a subagent that changes the slot pool reads the documents in `packages/slots/` and none about evals.

### IA-04 · Use descriptive names

Files, folders, interfaces, classes, variables and functions have names that say what they are. A name may be long when that makes it easier to read.

Example: `retryDelayMilliseconds` instead of `delay`.

### IA-05 · Produce tangible artifacts

An agent delivers its work as something that another agent or a command can check, not as a message in a chat. A direct answer to a question is enough when nobody else relies on it.

Example: an orchestrator writes a handoff document into a folder that a markdown rule governs. The markdown command checks it before a subagent reads it.

### IA-06 · Measure how knowledge is found

A change that should improve names, folders or context is good only when agents solve their tasks at least as well (PV-03 observe-every-run) and find the right document more often, or as often with fewer tokens. A single rename, or a structure that the Maintainer decided, does not wait for a measurement.

Example: the same questions run before and after a new index format, and the results decide whether it stays.

### IA-07 · Speak the ubiquitous language

Every agent reads the shared glossary and the glossary of its area, where one exists. It uses exactly those words in documents, code and conversation. A term has two words when one word alone would block an everyday word.

A new term is approved before the execution starts (PV-07 decide-before-execution). During the execution an agent invents no word: it describes a missing concept in plain words and proposes a term in its task report.

Example: the glossary says "Quality Gate", so "gate" stays free for `npm run gate`.

### IA-08 · Follow the Open Knowledge Format

The documents in knowledge folders, the glossaries and AGENTS.md follow the conventions of Google's Open Knowledge Format (OKF) where possible. A deviation is a decision and is written down.

Example: our index files carry a title and a description of their own, although OKF does not allow that below the root.

### IA-09 · Make navigation predictable with consistent names and layouts

The same kind of thing has the same name, the same place and the same inner structure in every area: documents, skills, evals and config as well as code. Whoever knows one area then finds the way in all others without a search. SA-07 uniform-packages applies this to packages and tooling folders.

Follow the structure set by a tenet or an ADR. Where neither decides, follow an established structure that fits the purpose. Where existing structures disagree, propose one before extending them. A deviation needs what `AGENTS.md` asks for.

Example: `product/`, `decision-records/` and `reports/` mean the same in `docs/` and in the `docs/` folder of every domain.
