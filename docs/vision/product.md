---
type: vision
title: Product Vision
description: What this repository builds and the six product tenets (PV-01 to PV-06). Read it before you decide what to build, what to automate or how far to trust a result.
status: draft
---

# Product Vision

## Direction

This repository builds an agentic factory: workflows for any kind of job, starting with software, knowledge work and content. The CLI is its universal machine, and one install makes a computer ready to work. The skills are the manuals for operating and tuning that machine. Each repository that uses the factory brings its own workflows, contracts and content, and this repository is one of them. Workers run on subscriptions first; an API key is a setting per worker. This is the direction: not every part exists yet.

## First-class citizens

Verification, evals and observability are first-class citizens in this factory.

### PV-01 · Engineer for proof

Before the work starts, decide what would prove the intended outcome, so that an independent agent or person can check it. A green check proves nothing when it tests something else.

Example: the goal is that a user can log in. The proof is a recorded login in the browser, not a passing unit test.

### PV-02 · Make evals easy to add

Adding an eval must be as simple as adding a unit test to a pure function. An eval case must be easy for a person to review, because evals are how a job climbs the trust ladder.

### PV-03 · Observe every run and improve by numbers

Observability, monitoring and tracing are built in, so that we can measure whether a change to code or context really helps: quality first, then tokens and duration.

Example: a shorter AGENTS.md saves tokens but fewer tasks succeed, so it is not an improvement.

## How we decide

### PV-04 · Automate what pays

A step becomes a command when that costs less to build, run and maintain than an agent that is accurate enough for the job. Leases, job states and gates are always code, because one mistake there damages other jobs.

Example: a command would need 10,000 lines of code and 20 minutes per run. An agent needs 2 minutes and reaches pass^5 in its eval, so it passes all five of five runs. The agent does it.

### PV-05 · Trust is earned on a ladder

Every kind of job starts on the first rung. The idea comes from Lauren Tan. It climbs when its proofs, evals and numbers hold up, and it descends when they get worse or the model changes. Only a person moves it up.

1. A person works with the agent step by step.
2. The agent works alone, and a person checks every result.
3. Another agent checks every result first, then a person does.
4. Another agent checks every result, and a person looks at samples.
5. No gate is left, and monitoring raises the alarm.

Example: a reviewer keeps finding the same naming mistake. A lint rule now catches it, and the job is ready for the next rung.

### PV-06 · Every feature can be consumed individually

A maintainer can use one feature without setting up everything else: with the CLI, and in some cases without it. What workers share, such as ticket leases, stays in the CLI. A hash shows whether a delivered file can be updated safely.

Example: a project uses only the markdown checks and never sets up evals or workflows.
