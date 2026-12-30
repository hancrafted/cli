---
title: Use triage in another project
description: Which files a project writes so that `hancrafted issue` lists its tickets with priority and next action, scores triage against its own answers and compares two runs, and what leaves the machine. Read it to set triage up outside this repository.
type: product
---

# Use triage in another project

A project uses triage by writing files. No code changes, and the procedure of the agent is the same everywhere. [The example of a bakery](../../examples/bakery) holds all of them.

| File | What it holds | In a commit |
| --- | --- | --- |
| `issue-triage.config.yaml` | Fields, values, rules, next actions, the columns of the list and the names in the ticket file. | As you like |
| `tickets.json` | A JSON array of tickets, in your own words. | As you like |
| `score/answers.json` | For scoring: the right value for each ticket, and who decided it. | Never |

The project has to be a git repository with a commit, because the agent works on a copy of `HEAD`. A repository with one `README.md` in it is enough. The agent can read each file of that commit and nothing else of your machine that [the isolation](../../../../docs/product/run-an-agent-isolated.md) keeps from it. A file that is not committed is not in the copy. It works on macOS only.

## Your config

The [keys of the config](triage-a-ticket.md#config) are those of this repository. A project without a tracker leaves `tracker` out. It still writes `waiting`, `states`, `parts` and `writes`; with a ticket file nothing is written anywhere, so one state, one part and `false` for each write are enough.

```yaml
waiting: new
states:
  new: { label: new, meaning: Nobody has sorted it yet., moves: {} }
fields:
  priority:
    meaning: How soon somebody has to act.
    choose: one
    rules:
      - When no till takes a payment, it is P1.
    values:
      P1: { meaning: The shop cannot sell., example: The till is dark., next: Call the shift lead now. }
      P3: { meaning: Nothing suffers this week., example: A sign is faded. }
parts:
  all: { fields: [priority], step: 1 }
writes: { comment: false, labels: false, close: false, description: false }
list: [priority]
ticketFile: { id: ref, title: subject, body: report }
```

`rules` is what your project decides about a field, in your words. It is the list that you edit when a decision changes.

## Your tickets

Without `ticketFile`, the file holds [the array that `gh` prints](triage-a-ticket.md#where-the-ticket-comes-from). With it, `ticketFile` gives the name of each value in your JSON. A name is a key of the ticket object itself, not a path into it.

| Key | Needed | The value in your file | Without it |
| --- | --- | --- | --- |
| `id` | yes | A text without control characters, or a number. | |
| `title` | yes | A text that is not empty. | |
| `body` | yes | A text. | |
| `comments` | no | A list of texts, or of objects with `text`. | No comments. |
| `labels` | no | A list of texts. | The ticket waits. |
| `state` | no | A text. A ticket is open when it is `open`, empty or not there. | The ticket is open. |
| `author`, `updatedAt` | no | Texts. The agent does not get them. | Empty. |

When you name `labels`, a ticket waits only when its list holds the label of the waiting state. A file whose tickets share an `id` is refused, and so is a ticket without an `id`, because no row could name it.

## List the waiting tickets

```sh
hancrafted issue triage --all --tickets tickets.json
hancrafted issue triage --all --tickets tickets.json --csv > list.csv
hancrafted issue triage --all --tickets tickets.json --json
hancrafted issue triage SB-101 --tickets tickets.json
```

The list has one row for each waiting ticket: `id`, `title`, each field of `list`, the reason and the next action. `--json` adds the quote. It runs one agent for each ticket, 4 at a time, and `--parallel <n>` changes that. It asks no tracker, writes nothing to one and records no decision.

- The first field of `list` sorts the rows, in the order of its values in the config. Value names that are whole numbers sort by their number.
- The reason is that of the first field of `list`.
- The next action is the `next` of the first field of `list` whose value has one, else of a following one, else `decide by hand`.
- A ticket whose proposal is refused, failed or timed out, or that cannot be read, stands at the top as `not triaged` with the problem. It has no priority. The command exits with 1 then.
- After 3 runs in a row that failed, such as with a used-up quota, no further ticket starts. The others are listed as not run.
- In CSV each cell is quoted, and a cell that starts like a formula gets a `'` before it.

The list is stored as a result in the [data folder](read-and-overrule-decisions.md#records), under `issue/<project>/lists/`, and the command prints the path. `<project>` is the repository of `tracker`, or `local--` and the name of the working directory.

## Score your own answers

Make a folder that no commit holds, such as `score/`, and write `answers.json` into it:

```json
{
  "tickets": "../tickets.json",
  "neverMiss": { "priority": ["P1"] },
  "keywords": { "priority": { "P1": ["payment"] } },
  "answers": {
    "SB-101": { "by": "the head baker", "expected": { "priority": "P1" } }
  }
}
```

| Key | What it holds |
| --- | --- |
| `tickets` | Optional. The ticket file, from the folder of the set. Default: `tickets.json` in it. |
| `answers.<id>` | `by`: who decided it. `expected`: a value for each field that is scored, or a list of values where a field takes several. Each answer names the same fields. |
| `neverMiss` | For a field, the values that triage must not miss. |
| `bars` | Optional. For a field, how many tickets have to be right. |
| `keywords` | Optional. The words of the keyword rule that the report shows beside the agent. |

One of `neverMiss` and `bars` has to be there.

```sh
hancrafted issue score labels --set score --model <name>
```

A real agent needs `EVALS_LIVE=1`. Each answer costs one agent run. A ticket that expects a value of `neverMiss` and is named none of them counts as missed, and so does one whose run failed. The bar is no miss. The report shows how many were caught out of all, each miss and each false alarm, with reason and quote, and the same for the keyword rule. A set without one ticket of such a value does not meet the bar: there was nothing to catch. In a field with `choose: one`, the keyword rule names the first value of the config when no word is in a ticket, so read its catches together with its false alarms.

The command starts no agent when `HEAD` holds any file of the folder or a file with the content of `answers.json`, because the agent could read the answers. It does not look at older commits. When an answer turns out to be wrong after a run, add it to `corrections.json` in the folder, [as in this repository](score-the-labels.md), and score the stored result again with `--rescore`. A change of `answers.json` or of the ticket file needs a new run.

## Compare two runs

```sh
hancrafted issue compare <result> <result>
```

The first result is before, the second after. Both can be lists, or both scores, of the same ticket file or set folder. The comparison names each ticket whose field changed, with both values and reasons, the tickets that appeared, disappeared or were not triaged, and for the config, skill, model, effort, agent, set, commit and release of `hancrafted` whether they differ. It prints the rules that were added and removed. When nothing differs, it names the changes as the variation of the agent and counts them. It starts no agent. The exit code is 0, or 2 for results that cannot be read or are of different files.

## What leaves the machine

For each ticket, the title, the body, the comments, the meanings, examples and rules of the fields and the skill go to the model host of the agent. The agent can read the files of `HEAD` and send them too. `next`, `list` and the names of `ticketFile` are not sent, and neither are authors, labels and the answers of a score. `--jev` also sends the tickets to requesty.ai, without your `rules`.

The stored results hold the reasons and quotes of the agent, which are words of your tickets. They stay on your machine.
