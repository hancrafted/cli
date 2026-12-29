---
title: Score the labels
description: How to run `hancrafted issue score labels`, which scores the labels of triage against closed tickets, what the report and the stored result hold and what leaves the machine.
type: product
---

# Score the labels

`hancrafted issue score labels` runs triage over closed tickets that it never saw and counts how often its labels match what the history did. It writes nothing to a tracker or to the repository.

```sh
EVALS_LIVE=1 hancrafted issue score labels
EVALS_LIVE=1 REQUESTY_API_KEY=... hancrafted issue score labels --jev
hancrafted issue score labels --rescore <result.json>
```

A run against a real agent CLI spends one agent run for each case, so it needs `EVALS_LIVE=1`, as `hancrafted eval` does. The set of this repository has [40 cases](../../../../evals/issue/labels/README.md).

| Option | What it does |
| --- | --- |
| `--set <folder>` | The folder with `set.json` and `corrections.json`. Default: `evals/issue/labels`. |
| `--config <file>` | Names another config than `issue-triage.config.yaml`. It has to name a `tracker`. |
| `--agent`, `--model`, `--effort` | As for [triage](triage-a-ticket.md). |
| `--parallel <n>` | How many cases run at the same time. Default: 4. |
| `--only <case,...>` | Runs only these cases. No bar is judged. |
| `--jev` | Also asks the classifier Jev. |
| `--rescore <result>` | Scores a stored result again with the corrections of today. No agent starts. |
| `--json` | Prints the result and the scores as one object. |

Each case goes through the same message, isolated run and check of the answer as `hancrafted issue triage`. The agent works on a copy of the commit that the set names, not of `HEAD`. The command refuses a commit that holds the set, because the agent could read the answers there.

## Why not an eval suite

The score has to run the path of triage itself, and its result is data: a later run is compared with the one that met the bar. A promptfoo suite sends its own message and ends with pass or fail for each row. So `hancrafted eval` is unchanged, and the isolated run is what starts an agent from a repository at a commit.

## What counts as right

A field is right when each label that must be there is named and no label is named that may not be there. A case whose run fails or whose proposal is refused is wrong for every field, and the report says why. It is never left out. Corrections change what is expected, and the report shows each score before and after them.

Beside the agent stands a keyword rule: for a field with one value, the value whose words of the set occur most often in title and body, the first value on a tie or without any; for another field, each value with a word in the text, and `none` without one. It costs nothing and shows what the score of the agent is worth.

## Jev

Jev is a classifier that answers typed questions and writes no text. `--jev` sends each case to `typesafe/jev-1.14.0` through requesty.ai with the key in `REQUESTY_API_KEY`. A field with one value becomes one `choice` question. Each value of another field becomes one yes-or-no question, and a value is named from a probability of 0.5. That limit is fixed. The answer goes only into the report. On status 429 the command waits as `Retry-After` says, at most three times and never longer than 10 minutes.

Jev reports tokens and no cost. The report computes the cost from the documented price of 0.042 dollars per million input tokens plus the 5% of requesty.ai, and says so.

## Result and report

The result is a JSON file below `<state directory>/issue/<owner>/<repository>/scores/` of the tracker of the config. It holds the date, the hashes of set, config and skill, agent, model, effort and commit, and for each case the labels with reasons and quotes or the problems, the time and the usage. It is written after each case. A stopped run keeps what it has and cannot be continued: `--rescore` reports it as incomplete.

The report is printed and written beside the result as Markdown. It holds each score against its bar, tokens, median duration and cost, each miss of the agent with a link and its reason, the cases without an answer, the corrections and the values that no case expects. Those are unproven.

| Exit code | Meaning |
| --- | --- |
| 0 | The agent meets every bar. |
| 1 | A bar is missed, or the run was partial. |
| 2 | Wrong usage, or a config or set that cannot be used. |

## What leaves the machine

Title and body of each case go to the model host of the agent, with the fields of the config and the skill. The agent may read the files of the copy and send them too. With `--jev`, title and body go to requesty.ai and to the host of the model behind it, with the meanings of the fields. The key is not printed or stored.
