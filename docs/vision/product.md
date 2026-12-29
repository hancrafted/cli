---
type: vision
title: Product Vision
description: What this repository builds and the seven product tenets (PV-01 to PV-07). Read it before you decide what to build, what to automate or how far to trust a result.
status: draft
---

# Product Vision

## Direction

This repository builds an Agentic Factory: Factory Workflows for any kind of task, starting with software, knowledge work and content. The CLI is its universal machine, and one install makes a computer ready to work. The skills are the manuals for operating and tuning that machine. Each repository that uses the factory brings its own Factory Workflows, Job Contracts and content, and this repository is one of them. Agents run on subscriptions first; an API key is a setting per agent. This is the direction: not every part exists yet.

## First-class citizens

Verification, evals and observability are first-class citizens in this factory.

### PV-01 · Engineer for proof

Before the work starts, decide what would prove the intended outcome, so that an independent agent or person can check it. A green check proves nothing when it tests something else.

Example: the goal is that a user can log in. The proof is a recorded login in the browser, not a passing unit test.

### PV-02 · Make evals easy to add

Adding an eval must be as simple as adding a unit test to a pure function. An eval case must be easy for a person to review, because evals are how a Workflow Job climbs the Trust Ladder.

### PV-03 · Observe every run and improve by numbers

Observability, monitoring and tracing are built in, so that we can measure whether a change to code or context really helps: quality first, then tokens and duration.

Example: a shorter AGENTS.md saves tokens but fewer tasks succeed, so it is not an improvement.

## How we decide

### PV-04 · Automate what pays

A step becomes a command when that costs less to build, run and maintain than an agent that is accurate enough for the Workflow Job. Leases, job states and the enforcement of Quality Gates are always code, because one mistake there damages other Workflow Jobs.

Example: a command would need 10,000 lines of code and 20 minutes per run. An agent needs 2 minutes and reaches pass^5 in its eval, so it passes all five of five runs. The agent does it.

### PV-05 · Trust is earned on a ladder

We engineer every Workflow Job to need no human review and as little prose as possible. Five layers create trust, from the cheapest to the most expensive:

1. Codebase: a good design makes mistakes hard.
2. Static analysis: types, lints and tests catch mistakes in the code.
3. Verification: evals, commands and LLM judges check whether the result works.
4. Prose: rules and skills guide the agent, and another agent reviews its work.
5. Human review.

The more complex or critical a Workflow Job is, the more layers it needs. It climbs the Trust Ladder when the cheaper layers prove that they catch what a more expensive one caught, and a person then switches that one off. It goes back down when the numbers get worse or the model changes. The idea comes from Lauren Tan.

Example: a new button colour needs only the first three layers. A larger feature adds a review by another agent, and a change to the login still adds a human review.

### PV-06 · Every feature can be consumed individually

A maintainer can use one feature without setting up everything else: with the CLI, and in some cases without it. What agents share, such as ticket leases, stays in the CLI. A hash shows whether a delivered file can be updated safely.

Example: a project uses only the markdown checks and never sets up evals or Factory Workflows.

### PV-07 · Decide before the execution starts

New terms, ADRs and decision records that the work needs are settled before the execution starts. The Maintainer approves them together in one round, so that the execution does not have to wait for a person. A decision that only comes up during the work goes into the report and waits for the next round.

Example: a plan for ticket leases brings one new term and one ADR. The Maintainer approves both with the plan, and the agent then works through the night without a question.
