---
title: Score the labels
description: How to run `hancrafted issue score labels`, which scores the labels of triage against closed tickets, how to continue a stopped run, how to ask the classifier Jev without showing its key to an agent, and what the report shows. Read it before a paid run.
type: product
---

# Score the labels

`hancrafted issue score labels` runs triage over closed tickets that it never saw and counts how often its labels match what the history did. It writes nothing to the tracker and records no decision, also when the config lets [triage](triage-a-ticket.md#what---write-writes) write. It reads the tracker only when a part with `score: labels` met a bar with this version before: then a new run without `--only`, and a `--continue` of one, first look whether that part fell back, so that [you do not pay for a score that cannot count](read-and-overrule-decisions.md#lift-a-part-again). It writes nothing to the repository either. When the score meets or misses the `bar` of a part, that is [written down](read-and-overrule-decisions.md#what-is-written-down) beside the result.

This document is about the set of closed tickets of this repository, `set.json`. A project without such a history writes [`answers.json`](use-triage-in-another-project.md#score-your-own-answers) instead. All that this document says about agents, `--only`, `--parallel`, `--continue`, `--jev` and `--rescore` holds for both.

```sh
EVALS_LIVE=1 hancrafted issue score labels --model <name>
EVALS_LIVE=1 hancrafted issue score labels --continue <result.json>
hancrafted issue score labels --rescore <result.json>
```

A run against a real agent CLI spends one agent run for each case, so it needs `EVALS_LIVE=1`, as `hancrafted eval` does. The set of this repository has [40 cases](../../../../evals/issue/labels/README.md).

| Command | What it does | Other options |
| --- | --- | --- |
| `--model <name>` | Starts a run and stores a new result. The model has no default, because a result has to name what it measured. | `--agent`, `--effort`, `--only`, `--parallel` |
| `--continue <result>` | Runs the cases of a stored result that have no answer. | `--parallel` |
| `--jev <result>` | Asks the classifier Jev for the cases of a stored result and adds its answers. No agent starts. | none |
| `--rescore <result>` | Scores a stored result again with the corrections of today. No agent starts. | none |

| Option | What it does |
| --- | --- |
| `--set <folder>` | The folder with `set.json` and `corrections.json`, or with `answers.json`. It may hold no link. Default: `evals/issue/labels`. |
| `--config <file>` | Names another config than `issue-triage.config.yaml`. With `set.json` it has to name a `tracker`. |
| `--agent`, `--effort` | As for [triage](triage-a-ticket.md). With `--agent claude` the command first prints that the run uses your own quota of Claude, or, where `AGENTS.md` holds that rule as here, that a run on Claude is allowed only when the Maintainer asks for it. |
| `--parallel <n>` | How many cases run at the same time. Default: 4. |
| `--only <case,...>` | Runs only these cases. No bar is judged, and the report names the cases that did not run. |
| `--json` | Prints the result and the scores as one object. |

Each case goes through the same message, isolated run and check of the answer as `hancrafted issue triage` with a config that has no [`guard`](close-and-ready-a-ticket.md#config). With guards, a score [still asks for labels only](#what-a-score-does-not-measure), so a paid result stays comparable. The agent works on a copy of the commit that the set names, not of `HEAD`.

Before any agent starts, the command searches the whole tree of that commit for the answer key: for a file with the content of `set.json`, and for any file below a folder whose path ends with `evals/issue/labels` or with the path of the `--set` folder. It compares paths without the case of letters. It refuses a commit that holds one, because the agent could read the answers there. A copy under another name with other spacing is not found.

## Why not an eval suite

The score has to run the path of triage itself, and its result is data: a later run is compared with the one that met the bar. A promptfoo suite sends its own message and ends with pass or fail for each row. So `hancrafted eval` is unchanged, and the isolated run is what starts an agent from a repository at a commit.

## What counts as right

A field is right when each label that must be there is named and no label is named that may not be there. Every case counts: one without a proposal is wrong for every field, and the report says why. Corrections change what is expected, and the report shows each score before and after them.

A case without a proposal is one of two kinds:

- **A refused answer.** The proposal is not valid, or the triage took longer than 10 minutes. This is a result of the agent. It stays wrong and never runs again. When [a brace that is never closed](triage-a-ticket.md#what-is-refused) hid the answer, the report says so for the case.
- **A failure of the run itself.** The CLI did not start, ended with another code than 0, reported an error such as a used-up quota or a missing sign-in, also with code 0, or ended or timed out before the model said anything. This says nothing about the agent, so `--continue` runs the case again.

## What each line of the scores shows

| Line | What it names | What it shows |
| --- | --- | --- |
| agent | the labels of the proposal | the score that the bar is for |
| keyword rule | the value whose words of the set occur most often in title and body, the first value on a tie; without any word `none`, or the first value for a field with exactly one value | what counting words already gets right, for no cost |
| always the commonest | for each field the one value that is right most often in this set | what an answer gets right that ignores the ticket. The value is picked with the answers of the set at hand, without the corrections, so before corrections no rule of one fixed value does better. |
| Jev | the answers of the classifier | what a cheap model without the repository gets right |

An agent whose score is close to one of the two rules has shown little, also when it meets the bar. The words of the keyword rule were written before the set was drawn and are not tuned to it.

## What a score does not measure

With a `guard` in the config, triage sends the evidence prompt together with the triage skill, and the agent answers with labels and a check. A score sends the triage skill alone. So it does not show whether the evidence prompt changes the labels.

This is accepted. A score with both texts would need a check for each closed ticket, at the commit of its time, and it would run that check. Two things limit the risk: a change of the evidence prompt makes a new version, which needs a new `since`, and decisions that you overrule make the part fall back. `summary` says it in one line for each part with `score: labels`.

## Which model ran

A bar is judged only for a model that is known, so that the same name means the same model tomorrow. A name is known when it holds a digit and no part of it is `latest`, `auto` or `default`. A digit in brackets does not count. So `claude-sonnet-5.5` is known. `auto`, `opus`, `sonnet[1m]`, `gpt` and `claude-sonnet-latest` are not, because they let the CLI of the agent choose the model. A run with such a name is stored and reported, but no bar is judged. When the CLI reports which models it used, the result holds them for each case and the report names them.

## After an outage

After 3 failures of the run itself in a row, no further case starts. The cases that still run end first. The result is incomplete, and its missing cases count as wrong. `--continue <result>` runs only the cases without an answer, with the agent, the model and the effort of the result, and writes into the same file. A case with a refused answer is not run again.

While a case has no answer, no bar is judged and the exit code is 1, also when enough cases are right.

It refuses a result when the set, the text of a ticket, what the agent reads of the config, the skill, the message, the version of `hancrafted` or the use of a stand-in is not the same as today. The report says how many cases were run again. A case that was running when you stopped the command is not stored as a failure and left no trace, so it is not in that number.

Three things to keep in mind:

- **One command at a time on one result file.** `--continue` and `--jev` write the whole file. So a command that works on a result holds a lock beside it, a folder that ends in `.lock-` and a number and that names its process. A second command is refused with that process number. A stopped command leaves its lock behind, and the next command takes it over, because the process is gone.
- **The same checkout for a run and its `--continue`.** The version of `hancrafted` does not tell two commits apart, so the command cannot see that the code changed in between.
- **Stop with Ctrl-C or TERM, not with KILL.** [Stopping a run](../../../../docs/product/run-an-agent-isolated.md#stop-a-run) ends its agents and removes their copies. KILL leaves both behind, and the agents go on spending tokens without a time limit.

When the result cannot be written, the command says so at once, starts no further case and exits with 2. What the file held before stays.

## Ask Jev

Jev is a classifier that answers typed questions and writes no text. `--jev` sends title and body of each case to `typesafe/jev-1.16.0` through requesty.ai. A field with one value becomes one `choice` question. Each value of another field becomes one yes-or-no question, and a value is named from a probability of 0.5. That limit is fixed. The answers go only into the result and the report. The result is written after each case. After 3 failed requests in a row, no further case is asked. A second `--jev` asks only the cases that have no answer yet. A refusal of Jev or an answer without a valid choice is an answer: it stays wrong. With another config or another model of Jev, all cases are asked again and the older answers are dropped.

The command reads the key from your login keychain, once and only when a case is left to ask. The key then stays in the memory of the command and goes only to requesty.ai. Store it once:

```sh
security add-generic-password -U -a "$USER" -s hancrafted-requesty -T "" -w
```

`-w` must be the last option and have no value: `security` then asks for the key, so it does not get into the history of your shell. `-T ""` trusts no program, so macOS asks you before the key is read. Choose "Allow", and only right after you started `--jev` yourself: the question looks the same when another program asks through `security`. After "Always Allow", or without `-T ""`, every program of your user can read the key without a question. Answer within a minute, else the command stops without a request. Give the key a low spending limit at requesty.ai, and allow it `typesafe/jev-1.16.0`.

```sh
EVALS_LIVE=1 hancrafted issue score labels --jev <result.json>
```

A key in `REQUESTY_API_KEY` is used instead of the one in the keychain. That is the only way on a system other than macOS. [An isolated agent can read the environment of other processes](../../../../docs/product/run-an-agent-isolated.md#what-it-does-not-protect) of the same user, so do this only where no agent runs, and do not use `export`. Every agent run of `hancrafted issue` refuses to start while `REQUESTY_API_KEY` is in its environment.

On status 429 the command waits as `Retry-After` says, at most three times and never longer than 10 minutes. After one status of 500 or above, or one request without an answer for 60 seconds, it tries once more. The wait does not count as duration. An answer that cannot be read is reported by a fixed sentence and never quoted.

Jev reports tokens and no cost. The report computes the cost from the documented price of 0.042 dollars per million input tokens plus the 5% of requesty.ai, and says for how many cases the tokens are known.

## Result and report

The result is a JSON file in `scores/`, beside the [records of the decisions](read-and-overrule-decisions.md#records) of the repository that the config names as its tracker. No system cleans up that folder, because the answers were paid for. The result is written after each case and holds:

- the date, the version of `hancrafted`, the agent, the model, the effort and the commit
- the hashes of the set, the config, the skill, and the message with an empty ticket, which also covers the text that `hancrafted` puts around the skill. The hash of the config covers only what the agent reads of it: the name, `meaning`, `choose` and `rules` of each field, and the name, `meaning` and `example` of each value. A changed `step`, `since`, `writes`, state, tracker or `labelPrefix` changes no answer, so a paid result stays the same as today
- the cases that ran and those that `--only` left out
- for each case a hash of the title, body, labels and comments that the agent read
- the rules of the fields, and the columns of `list` with their values
- with `answers.json`, a hash of the part of the config that decides which text is read: `ticketFile` and the waiting state
- for each case the labels with reasons and quotes or the problems, the time, the usage, and each earlier run that failed by itself
- the answers of Jev with their model, the hash of the config and the date of the last `--jev`

A run with `EVALS_COPILOT_BIN` or `EVALS_CLAUDE_BIN` is stored and reported as a stand-in and never meets a bar.

`--rescore` and `--jev` name each hash that differs from today's. They refuse a result of another set, because its cases can be other tickets.

The report is printed and written beside the result as Markdown. It holds each score against its bar, tokens, median duration and cost, each miss of the agent with a link and its reason, the cases without a proposal, the corrections and the values that no case expects. Those are unproven. Tokens and cost include the runs that failed by themselves. The median duration leaves them out.

| Exit code | Meaning |
| --- | --- |
| 0 | The agent meets every bar. |
| 1 | A bar is missed, or none was judged because the run was partial or incomplete, used a stand-in or named a model that is not known. |
| 130, 143, 129 | Stopped by INT, TERM or HUP. |
| 2 | Wrong usage, a config, set or result that cannot be used, a result that cannot be written, or nobody can tell whether a part fell back. |

## What leaves the machine

Title and body of each case go to the model host of the agent, with the fields of the config and the skill. The agent may read the files of the copy and send them too. With `--jev`, title and body go to requesty.ai and to the host of the model behind it, with the meanings of the fields. The key is not printed or stored.
