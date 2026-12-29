---
type: vision
title: Information Architecture Vision
description: How knowledge is arranged so that agents find it, and the eight tenets for it (IA-01 to IA-08). Read it before you name, place or write a document.
status: draft
---

# Information Architecture Vision

## Direction

Information architecture (IA) serves to maintain this repository as a knowledge base that is easy to read, easy to navigate and makes relevant context easy to discover. Names, labels, folder structure and context all work towards that, for agents and people alike. An agent is like a freelancer with amnesia: it is onboarded from zero in every session.

## Tenets

### IA-01 · Disclose progressively

An agent first sees a short description of what exists, and then opens only what its task needs. Only what every task needs is always loaded: the visions and the list of principles.

Example: AGENTS.md leads to a domain, and the domain's index leads to one document. `hancrafted markdown index` writes these indexes, and `hancrafted markdown check` fails when one is out of date.

### IA-02 · Keep a single source of truth

Every fact has one home. Other places point to it or are generated from it.

Example: code speaks for itself, so prose comments are forbidden in it. Only markers are allowed, such as a pointer to the decision behind a line.

### IA-03 · Give each area its own context

The repository is cut into areas, so that a subagent can work in one of them with only the documents of that area.

Example: a subagent that changes the slot pool reads the documents in `packages/slots/` and none about evals.

### IA-04 · Use descriptive names

Files, folders, interfaces, classes, variables and functions have names that say what they are. A name may be long when that makes it easier to read.

Example: `retryDelayMilliseconds` instead of `delay`.

### IA-05 · Produce tangible artifacts

An agent delivers its work as something that another agent or a command can check, not as a message in a chat.

Example: an orchestrator writes a handoff document. The markdown command checks it before a subagent reads it.

### IA-06 · Measure how knowledge is found

A change to names, folders or context is good only when agents find the right document more often or with fewer tokens.

Example: the same questions run before and after a new index format, and the results decide whether it stays.

### IA-07 · Speak the ubiquitous language

Every agent reads the GLOSSARY.md of the area it works in, and uses exactly those words in documents, code and conversation. A term has two words when one word alone would block an everyday word.

A new term is approved before the execution starts (PV-07). During the execution an agent invents no word: it describes a missing concept in plain words and proposes a term in its report.

Example: the glossary says "Quality Gate", so "gate" stays free for `npm run gate`.

### IA-08 · Follow the Open Knowledge Format

Markdown files follow the conventions of Google's Open Knowledge Format (OKF) where possible. A deviation is a decision and is written down.

Example: our index files carry a title and a description of their own, although OKF does not allow that below the root.
