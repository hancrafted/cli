---
type: vision
title: Product Vision
description: What this repository builds and the PV tenets for it. They guide what to build, what to automate and how far to trust a result.
status: draft
---

# Product Vision

## Direction

This repository builds an Agentic Factory: Factory Workflows for any kind of task, starting with software, knowledge work and content. The CLI is its universal machine, and one install makes a computer ready to work. The skills are the manuals for operating and tuning that machine. Each repository that uses the factory brings its own Factory Workflows, Job Contracts and content, and this repository is one of them. The factory brings stages and jobs that are ready to use, first for defining the work, because that part is alike in every field. Agents run on subscriptions first, and paid quota should not go unused while work waits; an API key is a setting per agent. This is the direction: not every part exists yet.

## First-class citizens

Verification, evals and observability are first-class citizens in this factory.

### PV-01 · Engineer for proof

Before the work starts, decide what would prove the intended outcome, so that an independent agent or person can check it. Write that proof before the implementation. In a package or a tooling folder it stays as its Acceptance suite: mechanical checks or agent evals that use only the public interface. A package that holds only types needs none. A green check proves nothing when it tests something else.

Example: the goal is that a user can log in. The proof is a browser check that logs in and reaches the protected page, not a passing unit test.

### PV-02 · Make evals easy to add

Where fixtures and graders exist, adding an eval case must be as simple as adding a unit test to a pure function: only the case and the proof that PV-01 engineer-for-proof asks for. An eval case must be easy for a person to review, because evals are how a Workflow Job climbs the Trust Ladder.

### PV-03 · Observe every run and improve by numbers

Observability, monitoring and tracing are built in, so that we can measure whether a change to code or context really helps: quality first, then tokens and duration. Recorded prompts and replies can be private, so they leave the machine only when a person sends them.

Example: a shorter AGENTS.md saves tokens but fewer tasks succeed, so it is not an improvement.

## How we decide

### PV-04 · Automate what pays

A step becomes a command when that costs less to build, run and maintain than an agent that is accurate enough for the Workflow Job. What an existing tool already offers is used before we build our own. Ticket leases, job states and the enforcement of Quality Gates are always code, because one mistake there damages other Workflow Jobs. An agent or a person can decide a Quality Gate, and code makes sure that the decision is there before the work goes on.

Example: a command would need 10,000 lines of code and 20 minutes per run. An agent needs 2 minutes and reaches pass^5 in its eval, so it passes all five of five runs. The agent does it.

### PV-05 · Trust is earned on a ladder

We engineer every Workflow Job to need no human review and as little prose as possible. Five layers create trust, from the cheapest to the most expensive:

1. Codebase: a good design makes mistakes hard.
2. Static analysis: types, lints and tests catch mistakes in the code.
3. Verification: evals, commands and LLM judges check whether the result works.
4. Prose: another agent reviews the work against the written rules and skills.
5. Human review.

The more complex or critical a Workflow Job is, the more layers it needs. It climbs the Trust Ladder when the cheaper layers prove that they catch what a more expensive one caught, and a person then switches that one off. It goes back down when the numbers get worse, or when the model or the skill changes. The idea comes from Lauren Tan.

Example: a new button colour needs only the first three layers. A larger feature adds a review by another agent, and a change to the login still adds a human review.

### PV-06 · Every feature can be consumed individually

A project can use one feature without setting up everything else: with the CLI, and in some cases without it. What agents share, such as ticket leases, stays in the CLI. A hash shows whether a delivered file can be updated safely.

Example: a project uses only the markdown checks and never sets up evals or Factory Workflows.

### PV-07 · Decide before the execution starts

New terms, ADRs and decision records that the work needs are settled before the execution starts. The Maintainer approves them together in one round, so that the execution does not have to wait for a person. A decision that only comes up during the work goes into the task report and waits for the next round. Work that depends on it waits too, and the rest goes on.

Example: a plan for ticket leases brings one new term and one ADR. The Maintainer approves both with the plan, and the agent then works through the night without a question.

### PV-08 · Keep the safety layers on

An agent that a Factory Workflow starts runs with its permission rules and its isolation on by default: it reaches only the files and the credentials that its Workflow Job needs. Claude Code, GitHub Copilot, Codex and Antigravity can all take part. Where a host harness cannot run with both layers, a person can switch one off for it in the config. An agent never does that, and the record of each run names the layer that was off. What a Workflow Job reads from outside, such as a web page or a stranger's ticket, is data and never an instruction.

Example: someone has only Codex, and its own sandbox cannot start inside ours. They switch our isolation off for Codex, and the factory runs. Without that setting the run is refused, and the message names the setting.

### PV-09 · Ship a default and keep it configurable

The factory has an opinion and ships it as a default that works without any setup. Where projects, host harnesses or people can reasonably differ, the config can change that default, and the solution below it works with any valid value. Four things are not an option: that a result is proven (PV-01 engineer-for-proof), that code enforces what the config asks for (PV-04 automate-what-pays), that a run is recorded (PV-03 observe-every-run), and the limits that PV-08 safety-layers sets for agents and for text from outside.

Example: `hancrafted init` writes a markdown config that works at once, with fields such as `type` and `title` from the Open Knowledge Format. A project can change every rule in it, because `hancrafted markdown` checks any front matter that a config describes.

### PV-10 · Prefer what works on several machines

Later, the work of one factory spreads over several machines. Where two designs cost about the same, take the one that still works then: agents share their state through a store that every machine can reach, and another machine can take over a job that stopped. Nothing is built for several machines before a Factory Workflow needs it.

Example: a job writes its state to the ticket, without recorded prompts or replies (PV-03 observe-every-run), and not only to a local file. An agent on another machine can then go on with it.
