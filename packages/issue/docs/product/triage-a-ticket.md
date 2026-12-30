---
title: Triage a ticket
description: When to use the skill `triage-ticket` and when `hancrafted issue triage`, how to run the command, what it writes to GitHub, what each key of its config means, which proposals it refuses and what of a ticket leaves the machine.
type: product
---

# Triage a ticket

`hancrafted issue triage <ticket>` asks an agent which labels one waiting ticket should carry, checks the answer and prints it. It writes to the tracker only with `--write`, and then only what the config allows. It never writes to the repository. With a config whose transitions have guards, it also [closes a ticket or makes it ready](close-and-ready-a-ticket.md).

```sh
hancrafted issue triage 87
hancrafted issue triage 87 --write
hancrafted issue triage --all --write --limit 5
hancrafted issue triage 87 --tickets tickets.json --agent claude --model opus --effort high --json
hancrafted issue triage --all --tickets tickets.json --csv
```

## The skill or the command

The skill [`triage-ticket`](../../../../skills/triage-ticket/SKILL.md) does the same in the agent harness that you already use. Say "triage ticket 87" there. Both read the same config, and both judge by [the same text](../../../../skills/triage-ticket/references/label-ticket.md): the command carries a copy of it and never reads an installed one.

| | The skill | The command |
| --- | --- | --- |
| Where it runs | In any agent harness, also Codex and Antigravity, with `gh` or with a ticket file alone | On macOS, with the CLI of Copilot or Claude and its token |
| Sandbox | None: the agent has your rights | [Isolated](../../../../docs/product/run-an-agent-isolated.md) |
| Quotes | The agent looks for them itself | Code checks them |
| Writes | Labels and one new comment for each run, after your yes, whatever `step` a part has. `writes: false` still wins. | What the step of each part allows |
| Records, steps and `--all` | None | Yes |

- **Use the skill** for a single ticket that you look at yourself, or where the command cannot run.
- **Use the command** for a ticket by somebody whom you do not trust, for many tickets, and whenever a part shall earn its step.

[Decision record 0003](../../../../docs/decision-records/0003-which-agents-run-isolated.md) says why the skill may run without a sandbox, and what the risk is. What you set through the skill [counts neither for nor against a decision](read-and-overrule-decisions.md#labels-that-the-skill-set) of the command.

The rest of this document is about the command.

## Run the command

It reads the config, then the ticket. A ticket that is closed, that does not have the label of the waiting state or that has the labels of two states is refused, and no agent starts. That does not hold for a file whose keys [`ticketFile`](use-triage-in-another-project.md#your-tickets) names: each ticket of it is triaged. A ticket of the tracker is named by its number without leading zeros. [A ticket of a file](use-triage-in-another-project.md) can have any name without control characters. The agent runs [in isolation](../../../../docs/product/run-an-agent-isolated.md) on a copy of `HEAD` of the repository in the working directory, for at most 10 minutes. That works on macOS only, and the CLI of the agent needs its sign-in token in the keychain. No agent starts while `REQUESTY_API_KEY` is in the environment, also with `--write` and `--all`, because [an agent could read it](score-the-labels.md#ask-jev). The command then reads and writes nothing.

| Option | What it does |
| --- | --- |
| `--write` | Writes the triage comment, the labels of each part that [counts as step 2](read-and-overrule-decisions.md#where-each-part-stands) and the [move to another state](close-and-ready-a-ticket.md#when-triage-moves-the-ticket). |
| `--all` | Triages all waiting tickets, oldest first. |
| `--limit <n>` | With `--all`: runs the agent for at most `n` tickets. Skipped tickets do not count. |
| `--again` | With `--all`: also triages a ticket again that [did not change since its last triage](#tickets-that-did-not-change). |
| `--tickets <file.json>` | Reads the ticket from a file instead of from GitHub. A file takes no writes, so `--write` is a usage error with it, and no decision is recorded. With `--all` it [lists the tickets of the file](use-triage-in-another-project.md#list-the-tickets). |
| `--parallel <n>`, `--csv` | Only with `--all` and `--tickets`: how many agents run at a time, and the list as CSV. |
| `--config <file>` | Names another config than `issue-triage.config.yaml` in the working directory. |
| `--agent copilot` or `claude` | The agent. Default: `copilot`. Codex and Antigravity do not run isolated. |
| `--model <name>`, `--effort <level>` | Passed to the agent. |
| `--json` | Prints one object with `ticket`, `agent`, `model`, then `proposal`, `problems` or `dropped`, `written` with `--write`, `finding` with [evidence](close-and-ready-a-ticket.md), and with `--write` also `move` with `to`, `made` (`true`, `false`, `"half"` or `"unknown"`) and, when the state stays, `reasons`, `leftOutComments` when comments were not sent to the agent, and `refusedConnections` when the sandbox refused any. With `--all`: one line for each ticket and one line with `counts`. A usage or config error is text on stderr, also with this option. |

`hancrafted issue refine` is a reserved name and has no command yet.

`EVALS_COPILOT_BIN` and `EVALS_CLAUDE_BIN` name another program for the agent, as they do for `hancrafted eval`. When one of them is set in your shell, triage starts that program in place of the agent.

## Where the ticket comes from

Without `--tickets`, the command reads and writes the repository of `tracker` with `gh`, so `gh` has to be installed and signed in. Without `--write` it only reads.

A comment by an author without `admin`, `maintain` or `write` permission never goes to the agent, with `--all` or for a named ticket. A stranger could otherwise ask the agent for something that the agent then publishes. The output, the record and the triage comment say how many comments were left out. The command asks GitHub once for each author and run. When it gets no answer, it starts no agent.

`gh` names the author of a comment only by a login. For a comment that the REST API shows as by the GitHub App `cli-triage[bot]`, it answered `cli-triage` and nothing that says App. The command asks for the permission of the user with that login. When a user with write access has the same login as an App, a comment by the App goes to the agent as one by that user.

A ticket file holds the array that this command prints, so one export of a tracker works as a file:

```sh
gh issue list --limit 10000 --json number,title,body,labels,state,author,updatedAt,comments > tickets.json
```

Without `--limit`, `gh` exports 30 tickets at most. A file whose tickets share a number is refused. A pull request is refused, because `gh issue view` finds it by its number too. `--all` skips one that carries the label of the waiting state. A file shows that a ticket is a pull request only when it holds `url`.

A file does not say who may write, so all its comments go to the agent. Nothing of such a run is published.

## What `--write` writes

The steps have a fixed order:

1. When a part is on step 2, the command reads the labels of the repository. When one is missing that triage could set, it stops before any agent run and prints the `gh label create` command for each.
2. It reads the ticket and runs the agent.
3. It reads the ticket again. When the ticket is closed by then, is not waiting any more, or its title, body, labels or comments changed, it writes nothing and reports the dropped decision. A comment by anyone counts as a change.
4. It saves a note before a write on this machine, with the labels that it is about to set. When that fails, it writes nothing to GitHub.
5. It sets the labels, then writes the comment, which says what happened to the labels. A run that also moves the ticket has [another order](close-and-ready-a-ticket.md#when-triage-moves-the-ticket).
6. It [records the decision](read-and-overrule-decisions.md#records). When that fails, the run fails and names what was written.

- **Labels:** only for a field whose part counts as step 2. For the fields, the command only adds labels. What it adds follows from the config, the ticket and the proposal alone, and no record decides it. When the ticket carries a label of a field, that label stays and the command adds none of the field. When it carries none, the command sets the proposed labels. So a label that triage set and you removed is set again by the next run, as long as the ticket waits, the run proposes it and the part still counts as step 2. Without [`keeps`](read-and-overrule-decisions.md#where-each-part-stands), the removal itself makes the part fall back. When the write fails, the command reads the ticket again. Labels that are there count as set. Labels that are absent count as not set when the command knows the message as a refusal by GitHub, such as a missing permission. After a time-out or any other error, they can still land, so the record says `unknown`.
- **Comment:** one comment on the ticket holds the proposal with the reason and the quote of each choice. A second run updates it and overwrites your edits in it, so answer in a comment of your own. The command finds its comment by a hidden marker at its start and updates only a comment that the signed-in user wrote. When there are two, it updates the newest and says so. No comment that begins with this marker is sent to the agent, whoever wrote it. So two accounts that triage the same repository do not read the comments of each other. A comment is not sent either when it begins with the hidden mark of [the skill `triage-ticket`](read-and-overrule-decisions.md#labels-that-the-skill-set), readable or not, or with the words "Triage by the skill `triage-ticket`". No quote may come from any of these. That holds for a ticket file too. A comment that mentions the skill further on is sent.

A reason is free text of an agent. It is published only when everything that the agent read of the ticket is by people who may write. For a named ticket by a stranger, the comment shows the values and the quotes, and says that the reason is in the record on the machine of the Maintainer.

Text from the ticket or the agent stands in the comment inside code spans on lines of a quote block, so that it mentions nobody, links no ticket and hides nothing. A text longer than 1000 characters is cut. When the comment is still longer than the 65,536 characters that GitHub accepts, the reasons are cut further, then the output of a check, then the quotes, and the comment says so. [Names of this machine](close-and-ready-a-ticket.md#what-the-comment-shows) are replaced.

A ticket has 10 minutes for all steps together. The command begins to write only when at least 60 seconds of them are left, and begins no write after them. Otherwise the run is recorded as failed. It never stops a write in the middle.

While a record of this repository cannot be read, [every part counts as step 1](read-and-overrule-decisions.md#records), so the command sets no label on any ticket. The output names the file, and the command still writes the comment.

When you stop the command with Ctrl-C or TERM, it ends the agent or the write that is going on and begins nothing else: no other write, also not the comment after the labels, and no further ticket of `--all`. It records no decision for that ticket. When it was stopped after step 4, the note before the write stays in the records, and `summary` shows the run as `unfinished`.

Nothing stops two runs at once, also on two machines. When both triage the same ticket, both can set labels of one field and both can create a comment, and each of them can take the labels of the other for the word of the Maintainer. Start one run at a time.

## All waiting tickets

`--all` takes the open tickets that carry the label of the waiting state, at most 1000. It skips a ticket whose author does not have `admin`, `maintain` or `write` permission, because an agent reads what the ticket says. Name such a ticket to triage it anyway. It also skips a ticket that [did not change since its last triage](#tickets-that-did-not-change). It also skips a ticket with the labels of two states, and names them. A ticket that fails does not stop the run, and the end shows how many were triaged, skipped, dropped and failed.

### Tickets that did not change

The comment of triage holds a hash of the ticket, on its own line under the marker. It covers the title, the body, the comments that were sent to the agent, so no comment of triage by any account and none that was left out, and the labels that the ticket has after the write. `--all` skips a waiting ticket as `already triaged` when the hash in the newest comment of triage by the signed-in user equals the hash of the ticket now. No record counts for this, and nobody without write access can cause a skip. So a person who removes or adds a label, changes the text or comments with write access brings the ticket back.

A changed config, skill, agent or model starts no new run, and neither does a change of the code. So a ticket that a new commit solved keeps its old decision, and a part that you switched on does not act on a ticket that was skipped. The same holds for a part that acts again after it was held back, such as after you repaired a record. `--again` triages such a ticket again.

There is no hash, so `--all` triages the ticket each time, when:

- no run wrote a comment, such as without `--write` or with `writes.comment: false`
- the comment holds no hash
- the run failed before it wrote the comment, or nobody knows whether it set the labels
- the comment announces a move

With `--limit`, such tickets are the same first ones again in each run, and the tickets after them are not reached.

When an earlier comment still holds the hash of the ticket, `--all` skips the ticket also after a failed run, such as one with `--again` whose agent failed. Name the ticket to triage it.

## Config

The config holds what differs from project to project. The procedure of the agent is a text that `hancrafted` carries, and it is the same everywhere.

| Key | What it holds |
| --- | --- |
| `tracker.kind`, `tracker.repository` | `github` and `owner/name`. A run with `--tickets` needs no `tracker`. |
| `waiting` | The state that triage picks up. It needs a label. |
| `states.<name>.label` | The label that puts a ticket into the state. A state with `closeAs` needs none. |
| `states.<name>.meaning` | What the state says about a ticket. |
| `states.<name>.closeAs` | `completed` or `not planned`, for a state that closes the ticket. |
| `states.<name>.transitions` | Where a ticket can go from this state, one `{ to, by, guard }` for each state, or `[]`. |
| `states.<name>.transitions[].to` | The state that the ticket goes to. |
| `states.<name>.transitions[].by` | Who moves it: `triage` or `human`. Code enforces only `triage`, as [Who a transition binds](#who-a-transition-binds) says. |
| `states.<name>.transitions[].guard` | Optional, and only in the waiting state. See [Close a ticket or make it ready](close-and-ready-a-ticket.md#config). |
| `fields.<name>.meaning` | What the field asks. The agent reads it. |
| `fields.<name>.choose` | `one` value, `some-or-none` (at least one value, or `none`), or `where-it-applies` (any number, also none). |
| `fields.<name>.labelPrefix` | What stands before a value in its label, such as `domain:`. |
| `fields.<name>.values.<value>.meaning`, `.example` | When the value is right, and one case of it. The agent decides by these. |
| `fields.<name>.values.<value>.next` | Optional. The next action that the value brings in a list. The agent does not get it. |
| `fields.<name>.rules` | Optional. What the project decides about the field, one text for each rule. The agent gets them with the field. |
| `list` | Optional. The fields that are columns of a list, in this order. Only a list needs it. |
| `ticketFile` | Optional. [The names of the values in a ticket file](use-triage-in-another-project.md#your-tickets) that `gh` did not write. |
| `parts.<name>.fields`, `.transitions` | The fields, and the states that triage can move a ticket to, that switch to the next step together. Each field is in exactly one part, and a state in at most one. |
| `parts.<name>.step` | `1` shows the proposal, `2` lets `--write` write it. |
| `parts.<name>.since` | Only and always with step 2: the date and time when you switched the part on, with a time zone, such as `2026-12-30T10:00:00Z`. One in the future is refused, and the message gives the present time in UTC. |
| `parts.<name>.bar` | Optional. [What has to hold for the part to act on step 2](read-and-overrule-decisions.md#where-each-part-stands): `score`, `confirmed` and `keeps`. A part without it never acts on step 2. |
| `parts.<name>.after` | Parts that have to be on step 2 before this one can be. |
| `writes.comment`, `.labels`, `.close` | Whether triage may write a comment, labels or close a ticket. `false` wins over a step. `close` covers each state with `closeAs`. |
| `decisions`, `prepare` | See [Close a ticket or make it ready](close-and-ready-a-ticket.md#config). |
| `writes.description` | Nothing reads this key yet. |

The command refuses the whole config, with each problem and its path, for an unknown key, a transition to a state that does not exist, two transitions of one state to the same target, a guard outside the waiting state, a `waiting` that is no state or has no label, a state without a label that does not close, a value named `none`, a field without values, a `list` that is empty, names a field twice or names no field, two states or values with the same label, and a label with a comma or a double quote, which `gh` reads as syntax. It refuses a key that is there twice, where `1` and `"1"` are the same key, and a name that is blank or holds a control or bidirectional character. It also refuses a part on step 2 that comes `after` a part on step 1, a field in no part or in two, and an unknown name. Labels are compared without case.

Three keys have another name than before: `moves` is now `transitions`, `closes` is now `closeAs` and `when` is now the `guard` of a transition of the waiting state. The command refuses an old key with its path and the new name, and reads no config that holds one. A [record](read-and-overrule-decisions.md#records) from before is still read: it holds the guard of a move as `when`, and code reads it as `guard`. No record is rewritten.

### Who a transition binds

Code enforces only `by: triage`: triage moves a ticket by itself along such a transition out of the waiting state, and along no other. A `by: human` transition is documentation, because GitHub lets a person change any label and close or reopen any ticket. List the ways back that you want, such as `needs-refinement` to the waiting state, so that the config says what you do. Nothing stops another way.

You switch a part on in the config file. Triage never changes that file:

```yaml
parts:
  labels: { fields: [type, domain], step: 2, since: 2026-12-30T10:00:00Z, bar: { score: labels } }
```

## Labels in this repository

The labels of the fields and of the states have to exist before triage can set them. `bug`, `needs-triage` and `ready-for-agent` exist in `hancrafted/cli`. The Maintainer creates the others once:

```sh
gh label create feature --repo hancrafted/cli --description "New or changed behaviour"
gh label create maintenance --repo hancrafted/cli --description "No behaviour that a user notices changes"
gh label create performance --repo hancrafted/cli --description "Time, memory, CPU, tokens or cost"
gh label create security --repo hancrafted/cli --description "Secrets, permissions, sandbox or untrusted input"
gh label create needs-refinement --repo hancrafted/cli --description "Needs more words before anybody can build it"
for domain in markdown init eval adr verify slots issue skills; do
  gh label create "domain:$domain" --repo hancrafted/cli --description "The change lands in $domain"
done
```

## What is refused

The agent answers with one JSON object that holds `fields`, with [evidence](close-and-ready-a-ticket.md#what-the-agent-offers) also `evidence`, and nothing else, and for each field a list of choices with `value`, `reason` and `quote`. The command takes the last JSON object of the answer. When that object is broken, the answer is refused, also when a good object stands before it. An object inside a broken one does not count, and neither does one after a brace or a quotation mark in braces that is never closed. A refusal names such a brace. It prints a proposal only when all of this holds, and otherwise lists every problem:

- There is no other key. A `state` in particular is refused, because code decides the state.
- Each field of the config is there, and there is no other field and no other value.
- The number of choices fits `choose`, `none` stands alone, and no value comes twice.
- Each choice has a reason and a quote, and the quote is in the title, the body or one comment of the ticket. Runs of white space count as one space. Characters that nobody sees, such as a zero-width space, do not count as text.
- A quote has at least 8 characters, or it is the whole title, body or comment.

The check of a quote shows that the words are in the ticket. It does not show that they support the choice. A person judges that.

A run also fails when the agent does not end within 10 minutes, ends with another code than 0 or reports an error, such as a used-up quota, also when it printed a proposal.

A ticket can be too long. The message with the skill, the fields and the ticket goes to the agent as one argument, so a message above 900,000 bytes is refused before the agent starts.

| Exit code | Meaning |
| --- | --- |
| 0 | Nothing failed. A dropped or skipped ticket is not a failure. |
| 1 | Refused or failed. With `--write`, also a repository that lacks a label. |
| 2 | Wrong usage, a config that cannot be used, or `REQUESTY_API_KEY` in the environment. |
| 130, 143, 129 | Stopped by INT, TERM or HUP. |

## What leaves the machine

The title, the body and the text of each comment by a person who may write go to the model host of the agent, together with the fields of the config and the skills, and with evidence the patterns of `decisions`. With `--tickets`, all comments go there, and so do the labels that `ticketFile` names. The agent may read the files of the copy of the repository and send them too. Authors are never sent, and neither are the labels of a ticket of the tracker.

With `--write`, the proposal goes to the tracker as a comment, with its quotes and, as described above, its reasons. The words of a quote are in the ticket already, but the agent chooses which words it quotes. That choice can carry a few bits to a stranger whose ticket asked for it. The agent reads the committed files of the repository and may put parts of them into a reason. Keep that in mind when the tracker is open to more people than the repository.

A named ticket can be text from a stranger. Every ticket reaches the agent as one JSON value after a sentence that says it is data. A model can still follow an instruction in it. The sandbox limits what such an agent can do, and the check of the answer limits what gets printed and written. In text from the ticket and the agent, each control character and each invisible character is printed as a space, and left out of a script and its output, which keep their tabs.
