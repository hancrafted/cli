---
title: Score the checks
description: How to run `hancrafted issue score checks`, which replays closed tickets on the code before and after their real change and says how often an agent's check is right, with its two bars, its report and its cost. Read it before a paid run.
type: product
---

# Score the checks

`hancrafted issue score checks` replays closed tickets and says how often a [check of an agent](close-and-ready-a-ticket.md) is right. Each case is a ticket with the commit of its real change. The agent gets the ticket and a copy of one commit, and code runs its check on the code before and after the change. The command calls no tracker, records no decision and writes nothing to the clones or to the repository.

```sh
EVALS_LIVE=1 hancrafted issue score checks --clones <folder> --model <name>
EVALS_LIVE=1 hancrafted issue score checks --clones <folder> --continue <result.json>
hancrafted issue score checks --rescore <result.json>
```

`--clones` names a folder with one clone for each repository of the set, named like the repository: `skills` and `markdown-harness` for the [set of this repository](../../../../evals/issue/checks/README.md). The clones are only read, and nothing is fetched. A commit that a clone does not have ends the command before any agent starts. It runs on macOS only, as [a check](../../../../docs/product/run-a-check.md) does.

| Option | What it does |
| --- | --- |
| `--model <name>` | The model of the agent. Without it the model is unknown, and no bar is met. |
| `--agent`, `--effort` | As for [triage](triage-a-ticket.md). |
| `--parallel <n>` | How many agent runs go at the same time. Default: 4. The checks do not count: they run one after the other. |
| `--only <case,...>` | Runs only these cases. No bar is met. |
| `--bugs` | Runs only the bugs. No bar is met. |
| `--set <folder>` | The folder with `set.json` and `already-solved.json`. Default: `evals/issue/checks`. |
| `--config <file>` | Names another config than `issue-triage.config.yaml`. |
| `--continue <result>` | Runs what has no answer in a stored result, with its agent, model and effort. |
| `--rescore <result>` | Scores a stored result again with `already-solved.json` of today. No agent starts. |
| `--json` | Prints the result and the bars as one object. |

A real agent needs `EVALS_LIVE=1`. With `--agent claude` the command first says whose quota the run uses, as [a score of the labels](score-the-labels.md) does.

## What it costs

A bug is run 3 times on the old code, because a check has to be right every time, and once on the new code. Every other case is run once on each. For the set of this repository that is 82 agent runs, and 20 with `--bugs`. The command prints the number before it starts. Each run also prepares a copy of both commits, which for `npm ci` took between a few seconds and half a minute on the machine where the set was built.

## What one run does

1. It runs the same path as triage of one ticket: the message with the skills, the fields and the decision patterns of the config, a prepared copy of the commit, the agent in that copy, the check of its answer and the scripts in [the check runner](../../../../docs/product/run-a-check.md). The copy holds the files of the one commit and a new history with one commit, so the agent cannot read the change that solved the ticket. The number of the case stands in place of the number of the ticket.
2. It runs the check that the agent offered on the other commit, so each check ran twice on the old and twice on the new code.
3. A script that says the thing is [gone](close-and-ready-a-ticket.md) always runs on the old code, also when the agent saw the new code.

The `prepare` commands of the set take the place of those of the config. They run outside the sandbox and with a network, on the committed code of the two repositories, so use `--set` only with a set that you trust.

**Checks run one after the other, whatever `--parallel` says**, because two prepared copies disturb each other. `--parallel` counts only for the agents. The time that a run waits for its turn does not count into [the 10 minutes of its ticket](triage-a-ticket.md#what-is-refused).

A check that the machine made unusable, such as when the system log could not be read, is run once more, and so is a preparation that failed. When it stays unusable, it counts as unusable and never as right. A check that did not end, that was refused an attempt or that gave two different codes is not run again.

A failed run, a refusal of the service of the agent, the stop after 3 failures in a row, `--continue` and stopping with Ctrl-C work as for [a score of the labels](score-the-labels.md#after-an-outage).

## What a check is called

| Verdict | On the old code | On the new code |
| --- | --- | --- |
| right | not solved | solved |
| red after the change | not solved | not solved |
| green before the change | solved | anything |
| unusable | not usable | anything |
| unusable | not solved | not usable |
| none | the agent offered no check | |

## The two bars

| Bar | Met when |
| --- | --- |
| Bugs | at least 4 of the 5 bugs have a right check in all 3 runs on the old code |
| Old code | no script of a run on the old code holds there, unless its case is in `already-solved.json` |

A script that says "gone" on the old code counts as one that holds, because the ticket was solved later and triage would have closed it. A run on the new code counts for neither bar: the report says how many of its checks are green there and red on the old code.

No bar is met by a run that is incomplete, that ran only some cases, that used a stand-in or that named no model.

## Result and report

The result is a JSON file in `scores/`, beside the [records of the decisions](read-and-overrule-decisions.md#records), with the report as Markdown next to it. It holds the version of `hancrafted`, the agent, the model, the effort, the hashes of the set, of the fields, of both skills and of the message, and for each run the answer, the scripts with their results and output, the time and the usage. Names of this machine, colour codes and unseen characters are taken out of each text before it is stored or printed. The paths of the result, the report and the clones are printed as they are.

The report holds both bars, the three runs of each bug, each script that holds on the old code with a link to its ticket, each wrong check with its output, the runs without a check, tokens, median duration and cost. A failed run is named and not left out.

| Exit code | Meaning |
| --- | --- |
| 0 | Both bars are met. |
| 1 | A bar is missed, or none was judged. |
| 2 | Wrong usage, a missing commit, or a config, set or result that cannot be used. |

## What leaves the machine

Title and body of each case go to the model host of the agent, with the fields of the config and the skills. The agent may read the files of the copy and send them too. The check scripts run without a network.
