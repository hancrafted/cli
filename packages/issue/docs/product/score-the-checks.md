---
title: Score the checks
description: How to run `hancrafted issue score checks`, which replays closed tickets on the code before and after their real change and says how often an agent's check is right, with its two bars, its report, its cost and what it counts for. Read it before a paid run.
type: product
---

# Score the checks

`hancrafted issue score checks` replays closed tickets and says how often a [check of an agent](close-and-ready-a-ticket.md) is right. Each case is a ticket with the commit of its real change. The agent gets the ticket and a copy of one commit, and code runs its check on the code before and after the change. The command records no decision and writes nothing to the tracker, to the clones or to the repository. It reads the tracker only [before a run that can meet a bar](#before-the-first-agent).

```sh
EVALS_LIVE=1 hancrafted issue score checks --clones <folder> --model <name>
EVALS_LIVE=1 hancrafted issue score checks --clones <folder> --continue <result.json>
hancrafted issue score checks --rescore <result.json>
```

`--clones` names a folder with one clone for each repository of the set, named like the repository: `skills` and `markdown-harness` for the [set of this repository](../../../../evals/issue/checks/README.md). The clones are only read, and nothing is fetched. A commit that a clone does not have ends the command before any agent starts. It runs on macOS only, as [a check](../../../../docs/product/run-a-check.md) does.

| Option | What it does |
| --- | --- |
| `--model <name>` | The model of the agent. Without it, or with a [name by which the CLI of the agent chooses the model](score-the-labels.md#which-model-ran), the model is unknown, and no bar is met. |
| `--agent`, `--effort` | As for [triage](triage-a-ticket.md). |
| `--parallel <n>` | How many agent runs go at the same time. Default: 4. The checks do not count: they run one after the other. |
| `--only <case,...>` | Runs only these cases. No bar is met. |
| `--bugs` | Runs only the bugs. No bar is met. |
| `--set <folder>` | The folder with `set.json` and `already-solved.json`. Default: `evals/issue/checks`. |
| `--config <file>` | Names another config than `issue-triage.config.yaml`. |
| `--continue <result>` | Grades what is not graded in a stored result, then runs what has no answer, with its agent, model and effort. |
| `--rescore <result>` | Scores a stored result again with `already-solved.json` of today. No agent starts. |
| `--json` | Prints the result and the bars as one object. |

A real agent needs `EVALS_LIVE=1`. With `--agent claude` the command first says whose quota the run uses, as [a score of the labels](score-the-labels.md) does.

## What it costs

A bug is run 3 times on the old code, because a check has to be right every time, and once on the new code. Every other case is run once on each. For the set of this repository that is 82 agent runs, and 20 with `--bugs`. Only the 82 can meet the bars, so `--bugs` is a cheap first look and no part of the way to step 2. The command prints the number of agent runs and of gradings before it starts. Each run prepares three copies: one for the agent, and one of each commit for the scripts. On the machine where the set was built, a preparation took between 3 seconds and half a minute.

## Before the first agent

A score counts only when it started after the part fell back, and a part falls back when a run sees why. So before a run over the whole set, and before a `--continue` of one that has agent runs left, the command looks whether a part with `score: checks` that had met a bar fell back, and writes that down. For this it reads the older tickets that changed from the tracker of the config. While nobody can tell, it starts no agent and ends with code 2. [Lift a part again](read-and-overrule-decisions.md#lift-a-part-again) has the whole rule. When no such part met a bar with this version, or the model is unknown, it asks the tracker nothing.

## What one run does

1. **It asks the agent**, as triage of one ticket does: the message with the skills, the fields and the decision patterns of the config, a prepared copy of the commit, and the agent in that copy. The copy holds the files of the one commit and a new history with one commit, so the agent cannot read the change that solved the ticket. The number of the case stands in place of the number of the ticket.
2. **It stores the answer** before it does anything else with it, also before the copy of the agent is removed.
3. **It judges the answer** as triage does, and stores the proposal with the whole evidence, or the problems with the text of a refused answer.
4. **It grades the scripts** in [the check runner](../../../../docs/product/run-a-check.md), on fresh copies of the old and of the new code. The check runs twice on each. A script that says the thing is [gone](close-and-ready-a-ticket.md) always runs on the old code, and on the new code when the agent saw that one.
5. **It stores what triage would have concluded** from these results on the code that the agent saw.

An answer is paid for once. Steps 3 to 5 need no agent, and `--continue` does them again for each answer that has no result yet.

The `prepare` commands of the set take the place of those of the config. They run outside the sandbox and with a network, on the committed code of the two repositories, so use `--set` only with a set that you trust.

**Checks run one after the other, whatever `--parallel` says**, because two prepared copies disturb each other. `--parallel` counts only for the agents.

**Run nothing else beside it that runs checks**: no second replay, no `hancrafted issue triage` with guards and no slow tests of this repository. The command locks its own result file only, so it cannot see them, and a disturbed check is not graded.

The agent has [the 10 minutes of its ticket](triage-a-ticket.md#what-is-refused), less the time of its preparation. Each script then has 10 minutes of its own on each commit. This is a difference from triage, where agent and scripts share the 10 minutes: a run whose scripts would have ended too late there has a result here.

## Not graded and unusable

| What happened | What it counts as |
| --- | --- |
| A copy could not be prepared, or the check runner could not see what a script tried or whose refusal macOS logged, also at the second attempt | **not graded**, with the reason. `--continue` grades it again. |
| A script did not end in time, or a signal ended it | **not graded** the first time, because a busy machine does that too. When it happens again with `--continue`, it is unusable. |
| A script tried something forbidden, gave two different codes, or ended with another code than 10 and 20 | **unusable** for good. This is the fault of the script. |

A copy that cannot be removed changes no result. The command names the case and goes on.

A run whose copy could not be prepared for the agent has no answer, and no agent started, so it cost nothing. A failed run, a refusal of the service of the agent, the stop after 3 failures in a row and stopping with Ctrl-C work as for [a score of the labels](score-the-labels.md#after-an-outage). `--continue` first grades, then starts agents. When it only has to grade, it needs no `EVALS_LIVE=1`. It prints how many of each are left, and after each run how many answers are not graded yet.

## What a check is called

| Verdict | On the old code | On the new code |
| --- | --- | --- |
| right | not solved | solved |
| red after the change | not solved | not solved |
| green before the change | solved | anything |
| unusable | unusable | anything |
| unusable | not solved | unusable |
| not graded | not graded | anything |
| not graded | not solved | not graded |
| none | the agent offered no check | |

## The two bars

| Bar | Met when |
| --- | --- |
| Bugs | at least 4 of the 5 bugs have a right check in all 3 runs on the old code |
| Old code | no script of a run on the old code holds there, unless `already-solved.json` names it for its case |

A script that says "gone" on the old code counts as one that holds, because the ticket was solved later and triage would have closed it. A run on the new code counts for neither bar: the report says how many of its checks are green there and red on the old code.

In the line of the second bar the report counts the scripts that were judged, not graded and unusable, the refused answers and the answers without a check. Unusable scripts and missing checks do not break this bar, so read the counts before you trust it.

No bar is met by a run that has no answer or no grading for something, that ran only some cases, that used a stand-in or whose model is unknown. The second bar is also not met when no script was judged. The numbers of both bars stand in `set.json` under `bars`.

## What the score counts for

A part of the config with the bar `score: checks`, such as `ready` in this repository, needs both bars met by the newest whole result of its version on the set of today. A result counts only with the agent, the model, the effort, the two skills, `fields` and the message of today. `already-solved.json` of today counts too: when you add an entry, score the result again with `--rescore`.

At its end every form of the command looks at the parts, as `hancrafted issue score labels` does. It writes down which part met its bar or fell back, and says so. A bar that also asks for `confirmed` tickets is written down by the next `hancrafted issue summary`. The score switches nothing on: [switch the part on](read-and-overrule-decisions.md#switch-a-part-on) yourself. Until then it stays on step 1 and only proposes.

## Result and report

A stored result is refused when a run offers a script and the result of that script is missing, or when it holds the result of a script that was not offered.

The result is a JSON file in `scores/`, beside the [records of the decisions](read-and-overrule-decisions.md#records), with the report as Markdown next to it. It holds the version of `hancrafted`, the agent, the model, the effort, the hashes of the set, of the fields, of the skill, of the evidence prompt and of the message, and for each run the proposal with its whole evidence or the text of the refused answer, the scripts with their results, the output of the usable ones, what triage would have concluded and the conditions that were not met, the models that the CLI of the agent reported, the time and the usage. Names of this machine, colour codes and unseen characters are taken out of each text before it is stored or printed. When `--continue` grades a stored script, it puts the names of this machine back first. So continue a run on the machine that started it. The paths of the result, the report and the clones are printed as they are.

The report holds both bars, the three runs of each bug, what is not graded, each script that holds on the old code with its hash and a link to its ticket, each wrong check, each gone script without a result, the runs without a check, tokens, median duration and cost. It also says for how many right checks triage would have proposed the bug as ready, and why not for the others. No bar rests on that. A failed run is named and not left out.

You can publish the report, but read it first, as [the comment of triage](close-and-ready-a-ticket.md#what-the-comment-shows). It follows the same rule:

- It shows the last 4,000 characters of the output of a script only when the script was usable: both runs ended with the same code of 10 or 20, and the log showed nothing forbidden.
- Of an unusable or not graded script it shows no output, and only a reason of which the script can choose nothing but the code that it ended with. When a copy could not be prepared, it says only that, because the `prepare` commands run outside the sandbox. The whole reason stands in the JSON file on this machine, and in the output of `--json`.
- Every text goes without the names of this machine, colour codes and characters that nobody sees.

A usable script can still print what the sandbox lets it read, such as the files of the commit or a variable of the login session.

| Exit code | Meaning |
| --- | --- |
| 0 | Both bars are met. |
| 1 | A bar is missed, or none was judged. |
| 130, 143, 129 | Stopped by INT, TERM or HUP. |
| 2 | Wrong usage, a missing commit, a config, set or result that cannot be used, a result that another command works on, or [nobody can tell whether a part fell back](#before-the-first-agent). |

## What leaves the machine

Title and body of each case go to the model host of the agent, with the fields of the config and the skills. The agent may read the files of the copy and send them too. The check scripts run without a network.
