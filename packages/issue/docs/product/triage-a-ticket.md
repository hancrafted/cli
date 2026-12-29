---
title: Triage a ticket
description: How to run `hancrafted issue triage`, what it writes to GitHub, what each key of its config means, which proposals it refuses and what of a ticket leaves the machine.
type: product
---

# Triage a ticket

`hancrafted issue triage <ticket>` asks an agent which labels one waiting ticket should carry, checks the answer and prints it. It writes to the tracker only with `--write`, and then only what the config allows. It never writes to the repository.

```sh
hancrafted issue triage 87
hancrafted issue triage 87 --write
hancrafted issue triage --all --write --limit 5
hancrafted issue triage 87 --tickets tickets.json --agent claude --model opus --effort high --json
```

It reads the config, then the ticket. A ticket that is closed, or that does not have the label of the waiting state, is refused and no agent starts. The agent runs [in isolation](../../../../docs/product/run-an-agent-isolated.md) on a copy of `HEAD` of the repository in the working directory, for at most 10 minutes. That works on macOS only, and the CLI of the agent needs its sign-in token in the keychain.

| Option | What it does |
| --- | --- |
| `--write` | Writes the triage comment, and the labels of each part that is on step 2. |
| `--all` | Triages all waiting tickets, oldest first. |
| `--limit <n>` | With `--all`: runs the agent for at most `n` tickets. Skipped tickets do not count. |
| `--again` | With `--all`: also triages a ticket again that was triaged before and did not change. |
| `--tickets <file.json>` | Reads the ticket from a file instead of from GitHub. A file takes no writes, so `--write` and `--all` are usage errors with it, and no decision is recorded. |
| `--config <file>` | Names another config than `issue-triage.config.yaml` in the working directory. |
| `--agent copilot` or `claude` | The agent. Default: `copilot`. Codex and Antigravity do not run isolated. |
| `--model <name>`, `--effort <level>` | Passed to the agent. |
| `--json` | Prints one object with `ticket`, `agent`, `model`, then `proposal`, `problems` or `dropped`, `written` with `--write`, and `refusedConnections` when the sandbox refused any. With `--all`: one line for each ticket and one line with `counts`. |

`hancrafted issue refine` is a reserved name and has no command yet.

## Where the ticket comes from

Without `--tickets`, the command reads and writes the repository of `tracker` with `gh`, so `gh` has to be installed and signed in. Without `--write` it only reads.

A ticket file holds the array that this command prints, so one export of a tracker works as a file:

```sh
gh issue list --json number,title,body,labels,state,author,updatedAt,comments > tickets.json
```

## What `--write` writes

The command reads the ticket, runs the agent and reads the ticket again. When the ticket is closed by then, is not waiting any more, or its title, body, labels or comments changed, it writes nothing and reports the dropped decision. Otherwise it writes the comment and then the labels.

- **Comment:** one comment on the ticket holds the proposal with the reason and the quote of each choice. A second run updates it. The command finds it by a hidden marker at its start and updates only a comment that the signed-in user wrote. When there are two, it updates the newest and says so. Its own comment is not sent to the agent.
- **Labels:** only for a field whose part is on step 2. The command only adds labels. When the ticket already carries a label of the field that differs from the proposal, or when a label that triage set before is gone, it adds none for that field and shows it as overruled. When the repository lacks a proposed label, it adds no label to that ticket, names the missing ones and fails.

Text from the ticket or the agent stands in the comment inside code spans on lines of a quote block, so that it mentions nobody, links no ticket and hides nothing. A text longer than 1000 characters is cut.

A ticket has 10 minutes for all steps together. After that, the command writes nothing and records `failed: longer than 10 minutes`. It checks the time before the first write and never stops between two writes. A write that fails is recorded with what was written before it.

## All waiting tickets

`--all` takes the open tickets that carry the label of the waiting state, at most 1000. It skips a ticket whose author does not have `admin`, `maintain` or `write` permission, because an agent reads what the ticket says. Name such a ticket to triage it anyway. It also skips a ticket that was triaged before with the same title, body and comments, the same agent, model and effort, and the same skill and config. A run without `--write` does not count for a run with `--write`. A ticket that fails does not stop the run, and the end shows how many were triaged, skipped, dropped and failed.

## Config

The config holds what differs from project to project. The procedure of the agent is a skill that `hancrafted` carries, and it is the same everywhere.

| Key | What it holds |
| --- | --- |
| `tracker.kind`, `tracker.repository` | `github` and `owner/name`. A run with `--tickets` needs no `tracker`. |
| `waiting` | The state that triage picks up. It needs a label. |
| `states.<name>.label` | The label that puts a ticket into the state. A state with `closes` needs none. |
| `states.<name>.meaning` | What the state says about a ticket. |
| `states.<name>.closes` | `completed` or `not planned`, for a state that closes the ticket. |
| `states.<name>.moves.<state>` | Who may move a ticket there: `triage` or `human`. |
| `fields.<name>.meaning` | What the field asks. The agent reads it. |
| `fields.<name>.choose` | `one` value, `some-or-none` (at least one value, or `none`), or `where-it-applies` (any number, also none). |
| `fields.<name>.labelPrefix` | What stands before a value in its label, such as `domain:`. |
| `fields.<name>.values.<value>.meaning`, `.example` | When the value is right, and one case of it. The agent decides by these. |
| `parts.<name>.fields`, `.moves` | The fields, and the states that triage can move a ticket to, that switch to the next step together. Each field is in exactly one part, and a state in at most one. |
| `parts.<name>.step` | `1` shows the proposal, `2` lets `--write` write it. |
| `parts.<name>.since` | Only and always with step 2: the date and time when you switched the part on, such as `2026-12-30T10:00:00Z`. |
| `parts.<name>.after` | Parts that have to be on step 2 before this one can be. |
| `writes.comment`, `.labels`, `.close` | Whether triage may write a comment, labels or close a ticket. `false` wins over a step. Nothing closes a ticket yet. |
| `writes.description` | Nothing reads this key yet. |

The command refuses the whole config, with each problem and its path, for an unknown key, a move to a state that does not exist, a `waiting` that is no state or has no label, a state without a label that does not close, a value named `none`, a field without values, and two states or values with the same label. It also refuses a part on step 2 that comes `after` a part on step 1, a field in no part or in two, and an unknown name. Labels are compared without case. No move is made yet.

You switch a part on in the config file. Triage never changes that file:

```yaml
parts:
  labels: { fields: [type, domain], step: 2, since: 2026-12-30T10:00:00Z }
```

## Labels in this repository

The labels of the fields have to exist before triage can set them. `bug` exists in `hancrafted/cli`. The Maintainer creates the others once:

```sh
gh label create feature --repo hancrafted/cli --description "New or changed behaviour"
gh label create maintenance --repo hancrafted/cli --description "No behaviour that a user notices changes"
gh label create performance --repo hancrafted/cli --description "Time, memory, CPU, tokens or cost"
gh label create security --repo hancrafted/cli --description "Secrets, permissions, sandbox or untrusted input"
for domain in markdown init eval adr verify slots issue skills; do
  gh label create "domain:$domain" --repo hancrafted/cli --description "The change lands in $domain"
done
```

## What is refused

The agent answers with one JSON object that holds `fields` and nothing else, and for each field a list of choices with `value`, `reason` and `quote`. The command takes the last JSON object of the answer. It prints a proposal only when all of this holds, and otherwise lists every problem:

- There is no key besides `fields`. A `state` in particular is refused, because code decides the state.
- Each field of the config is there, and there is no other field and no other value.
- The number of choices fits `choose`, `none` stands alone, and no value comes twice.
- Each choice has a reason and a quote, and the quote is in the title, the body or one comment of the ticket. Runs of white space count as one space.

The check of a quote shows that the words are in the ticket. It does not show that they support the choice. A person judges that.

A run also fails when the agent does not end within 10 minutes or ends with another code than 0, also when it printed a proposal.

| Exit code | Meaning |
| --- | --- |
| 0 | Nothing failed. A dropped or skipped ticket is not a failure. |
| 1 | Refused or failed. |
| 2 | Wrong usage or a config that cannot be used. |

## What leaves the machine

The title, the body and the text of each comment of the ticket go to the model host of the agent, together with the fields of the config and the skill. The agent may read the files of the copy of the repository and send them too. Authors and labels of the ticket are not sent.

With `--write`, the proposal with its reasons and quotes goes to the tracker as a comment.

The ticket is text from a stranger. It reaches the agent as one JSON value after a sentence that says it is data. A model can still follow an instruction in it. The sandbox limits what such an agent can do, and the check of the answer limits what gets printed and written. Control characters are removed from all text that is printed.
