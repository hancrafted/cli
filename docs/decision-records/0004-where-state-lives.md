---
title: Where state lives
description: Where hancrafted keeps its CPU slots, the pass stamp, the setup manifest, run records, prompts and the state of a job, who can read each of them, and what that means for a second machine. Read it before you store something new or let another machine pick up work.
type: technical-decision
status: accepted
---

# Where state lives

## Context

hancrafted keeps several kinds of state, and each has another reader. A CPU slot matters to one machine, a job matters to everybody who could take it over. One store for all of them would either send private text to other machines or make a local check wait for the network.

PV-10 cloud-and-multi-machine asks for two things: another machine can pick up the work where that costs little, and a design that shares state between machines names its PACELC trade-offs. Those are availability or consistency while the network is split, and latency or consistency otherwise.

## Decision

Each kind of state has one place:

| State | Place | Who can read it | Trade-off between machines |
| --- | --- | --- | --- |
| CPU slots | the user's state folder | all runs of one user on one machine | none, a CPU is never shared across machines |
| Pass stamp | the git folder of the checkout | this checkout | none; another machine checks again |
| Setup manifest | the repository, committed | everybody with the repository | git: consistent per commit, and stale until a pull |
| Run records | `.hancrafted/runs/`, ignored by git | this checkout | none; an export is a copy |
| Recorded prompts and replies | the machine that made them | the person at that machine | never shared (PV-03 observe-every-run) |
| Job state | the ticket or the pull request | everybody with access to the tracker | during a partition the work waits: consistency before availability. Otherwise a fresh read before each write: consistency before latency |

No command writes run records yet. The Story `run-records` builds them, and [ARCH-023 run-records](../../.archgate/adrs/ARCH-023-run-records.md) holds their rules.

## Consequences

Only the setup manifest and the state of a job reach a second machine without an export. So another machine can take over a job, and it checks the commit again before it pushes.

The price is that work on a job stops while the tracker cannot be reached, and that each write to the tracker costs one more read.
