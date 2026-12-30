---
title: Use triage in another project
description: Which files a project writes so that `hancrafted issue` lists its tickets with priority and next action, scores triage against its own answers and compares two runs, and what leaves the machine. Read it to set triage up outside this repository.
type: product
---

# Use triage in another project

A project uses triage by writing files. No code changes, and the procedure of the agent is the same everywhere. [The example of a bakery](../../examples/bakery) holds all of them.

## What the machine needs

- macOS. The isolation of the agent works nowhere else.
- The CLI of the agent: GitHub Copilot, which is the default, or Claude Code with `--agent claude`.
- A token for that CLI in the keychain. [Create and store a token](../../../../docs/product/run-an-agent-isolated.md#create-and-store-a-token) says how. A CLI that is signed in for your own use is not enough.

## The files

| File | What it holds | In a commit |
| --- | --- | --- |
| `issue-triage.config.yaml` | Fields, values, rules, next actions, the columns of the list and the names in the ticket file. | As you like |
| `tickets.json` | A JSON array of tickets, in your own words. | As you like |
| `answers.json`, in a folder of its own | For scoring: the right value for each ticket, and who decided it. | Never |

The project has to be a git repository with a commit, because the agent works on a copy of `HEAD`. A repository with one `README.md` in it is enough. The agent can read each file of that commit and nothing else of your machine that [the isolation](../../../../docs/product/run-an-agent-isolated.md) keeps from it. A file that is not committed is not in the copy.

## Your config

The [keys of the config](triage-a-ticket.md#config) are those of this repository. A project without a tracker leaves `tracker` out. It still writes `waiting`, `states`, `parts` and `writes`; with a ticket file nothing is written anywhere, so one state, one part and `false` for each write are enough.

```yaml
waiting: new
states:
  new: { label: new, meaning: Nobody has sorted it yet., transitions: [] }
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

Without `ticketFile`, the file holds [the array that `gh` prints](triage-a-ticket.md#where-the-ticket-comes-from). With it, `ticketFile` gives the name of each value in your JSON. A name is a key of the ticket object itself, not a path into it. Every ticket of such a file is triaged: the file has no state that would leave one out.

| Key | Needed | The value in your file | Without it |
| --- | --- | --- | --- |
| `id` | yes | A text without control characters, or a number. | |
| `title` | yes | A text that is not empty. | |
| `body` | yes | A text. | |
| `comments` | no | A list of texts, or of objects with `text` or `body`. | No comments. |
| `labels` | no | A list of texts, or of objects with `name`. They go to the agent and never decide whether a ticket is triaged. | No labels. |

The command refuses the file or the config, and starts no agent, when:

- two tickets share an `id`, or a ticket has none, because no row could name it
- `ticketFile` names a key that no ticket of the file has, such as a misspelled one
- two names of `ticketFile` point to the same key
- a ticket names a key twice, because the last one would win without a word. The message gives the place in the file, such as `tickets.json[1]` for the second ticket

A file in the shape of `gh` does have states. There, a ticket that is closed, that does not carry the label of the waiting state or that carries the labels of two states is left out. The list names each one with the reason: below the table, under `leftOut` with `--json` and in the stored result, and on stderr with `--csv`.

## List the tickets

```sh
hancrafted issue triage --all --tickets tickets.json
hancrafted issue triage --all --tickets tickets.json --csv > list.csv
hancrafted issue triage --all --tickets tickets.json --json
hancrafted issue triage SB-101 --tickets tickets.json
```

A list asks for labels only: when a config has both `ticketFile` and a transition with a [`guard`](close-and-ready-a-ticket.md#config), the list says that the guards, `decisions` and `prepare` do nothing there. The last command above, for one ticket, does ask for evidence, runs the check and proposes the state. A label of the file can then keep the ticket from being called ready, as [a label of the tracker](close-and-ready-a-ticket.md#what-code-concludes) does.

The list has one row for each ticket that was not left out: `id`, `title`, each field of `list`, the reason and the next action. `--json` adds the quote. It runs one agent for each ticket, 4 at a time, and `--parallel <n>` changes that. It asks no tracker, writes nothing to one and records no decision.

- The first field of `list` sorts the rows, in the order of its values in the config. Value names that are whole numbers sort by their number.
- The reason is that of the first field of `list`.
- The next action is the `next` of the first field of `list` whose value has one, else of a following one, else `decide by hand`.
- A ticket whose proposal is refused, failed or timed out, or that cannot be read, stands at the top as `not triaged` with the problem. It has no priority. The command exits with 1 then.
- After 3 runs in a row that failed, such as with a used-up quota, no further ticket starts. The others are listed as not run.
- When no ticket is left to triage, the command says so and exits with 1.
- In CSV each cell is quoted, and a cell that starts like a formula gets a `'` before it, also with a full-width sign such as `＝`.

The list is stored as a result in the [data folder](read-and-overrule-decisions.md#records), under `issue/<project>/lists/`, and the command prints the path. `<project>` is the repository of `tracker`, or `local--` and the name of the working directory.

## Score your own answers

Make a folder of its own outside the repository, such as `../shop-score`, and write `answers.json` into it:

```json
{
  "tickets": "../shop/tickets.json",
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
| `answers.<id>` | `by`: who decided it. `expected`: a value for each field that is scored, or a list of values where a field takes several. Each answer names the same fields. A field with `choose: one` takes exactly one value. |
| `neverMiss` | For a field, the values that triage must not miss, at least one. |
| `bars` | Optional. For a field, how many tickets have to be right. |
| `keywords` | Optional. The words of the keyword rule that the report shows beside the agent. |

One of `neverMiss` and `bars` has to be there. The command refuses an unknown field or value, an answer that no proposal can meet and a key that is there twice, each with its path. A ticket of the file without an answer is not scored, and the report names it.

```sh
EVALS_LIVE=1 hancrafted issue score labels --set ../shop-score --model <name>
```

A real agent needs `EVALS_LIVE=1`. Each answer costs one agent run.

`neverMiss` is counted for each value on its own:

- **Missed:** a ticket expects the value and is not named it, also when it is named another value of the list. With `["P1", "P2"]`, a P1 that is called P2 is a missed P1. A ticket whose run failed is missed too.
- **False alarm:** a ticket is named the value and does not expect it.
- **The bar:** no miss for any value of the list. A value that no ticket of the set expects does not meet the bar, because there was nothing to catch. So list only values that your answers hold.

The report has a row for each value, for the agent and for the keyword rule, with how many were caught out of all. It names each miss and each false alarm with what was expected and what was named, and for the agent with reason and quote. In a field with `choose: one`, the keyword rule names the first value of the config when no word is in a ticket, so read its catches together with its false alarms. The table counts before and after the corrections, and the bar is for the counts after them. A miss that a correction removed is still named, with the reason of the correction.

With `--only`, or after a run that stopped early, the report and `notRun` of `--json` name each ticket that did not run. The row of a value says `not run` with the tickets that expect it.

The command starts no agent when `HEAD` holds any file of the folder or a file with the content of `answers.json`, because the agent could read the answers. It compares the real paths and ignores the case of letters. It refuses a link in the folder, because the link can lead to a file of the commit, and `--set .`, because then the folder is the whole repository.

It cannot find everything. A copy of the answers under another name and with other spacing is not found, and older commits are not searched. So keep the folder and each copy of the answers outside the repository.

When an answer turns out to be wrong after a run, add it to `corrections.json` in the folder, [as in this repository](score-the-labels.md), and score the stored result again with `--rescore`. A change of `answers.json` or of the ticket file needs a new run.

## Compare two runs

```sh
hancrafted issue compare <result> <result>
```

The first result is before, the second after. Both can be lists, or both scores, of the same ticket file or set folder. The comparison starts no agent and shows, in this order:

1. For each thing that decides a proposal, `same`, `differs` or `unknown`. `reading` is the part of the config that decides which text is read: `ticketFile` and the waiting state. The model is `unknown` when neither run named one, because the default of a CLI can change. The same holds for the effort. So name both, with `--model` and `--effort`, for runs that you want to compare.
2. The rules that were added, removed or moved.
3. The tickets that lost their triage or disappeared, with the old values and the problem. Those that lost the first value of the first field of `list` come first.
4. Each ticket whose field changed, with both values and reasons.
5. The tickets of which the agent read another text, and those that appeared, that a list left out, or that were triaged only in the second result.

Below point 1 it says for each result what is missing in it. A result is partial when `--only` left tickets out, and incomplete when a ticket has no answer because its run failed or never started. Tickets that `--only` left out of both results stand under "In neither result".

It calls a change the agent's own variation only when the agent read the same text of that ticket and all of point 1 is `same`. Only `set` may differ, because another ticket or answer in the file changes nothing for this one. When a stand-in answered in both results, it says so and calls nothing variation. A result does not store the version of the agent's CLI, so the comparison cannot see an update of that CLI between the two runs.

| Exit code | Meaning |
| --- | --- |
| 0 | Both results are whole, and every ticket that they hold was triaged. |
| 1 | A result is partial or incomplete or does not store whether it is partial, or a ticket was not triaged in it. |
| 2 | A result cannot be read, or the results are of different files. |

## What leaves the machine

For each ticket, the title, the body, the comments, the labels when `ticketFile` names them, the meanings, examples and rules of the fields and the skill go to the model host of the agent. The agent can read the files of `HEAD` and send them too. With a `guard` in the config, a run for one ticket also sends the evidence prompt and the patterns of `decisions`. `next`, `list` and the names of `ticketFile` are not sent, and neither are the other keys of your tickets and the answers of a score. `--jev` also sends the tickets to requesty.ai, without your `rules`.

The stored results hold the reasons and quotes of the agent, which are words of your tickets. They stay on your machine.
