---
title: Triage a ticket
description: How to run `hancrafted issue triage`, what each key of its config means, which proposals it refuses and what of a ticket leaves the machine.
type: product
---

# Triage a ticket

`hancrafted issue triage <ticket>` asks an agent which labels one waiting ticket should carry, checks the answer and prints it. It writes nothing, neither to the tracker nor to the repository.

```sh
hancrafted issue triage 87
hancrafted issue triage 87 --tickets tickets.json --agent claude --model opus --effort high --json
```

It reads the config, then the ticket. A ticket that is closed, or that does not have the label of the waiting state, is refused and no agent starts. The agent runs [in isolation](../../../../docs/product/run-an-agent-isolated.md) on a copy of `HEAD` of the repository in the working directory, for at most 10 minutes. That works on macOS only, and the CLI of the agent needs its sign-in token in the keychain. No agent starts while `REQUESTY_API_KEY` is in the environment, because [an agent could read it](score-the-labels.md#ask-jev).

| Option | What it does |
| --- | --- |
| `--tickets <file.json>` | Reads the ticket from a file instead of from GitHub. |
| `--config <file>` | Names another config than `issue-triage.config.yaml` in the working directory. |
| `--agent copilot` or `claude` | The agent. Default: `copilot`. Codex and Antigravity do not run isolated. |
| `--model <name>`, `--effort <level>` | Passed to the agent. |
| `--json` | Prints one object with `ticket`, `agent`, `model`, then `proposal` or `problems`, and `refusedConnections` when the sandbox refused any. A usage or config error is text on stderr, also with this option. |

`hancrafted issue refine` is a reserved name and has no command yet.

`EVALS_COPILOT_BIN` and `EVALS_CLAUDE_BIN` name another program for the agent, as they do for `hancrafted eval`. When one of them is set in your shell, triage starts that program in place of the agent.

## Where the ticket comes from

Without `--tickets`, the command runs `gh issue view` for the repository of `tracker`, so `gh` has to be installed and signed in. It is the only call to the tracker.

A ticket file holds the array that this command prints, so one export of a tracker works as a file:

```sh
gh issue list --limit 10000 --json number,title,body,labels,state,author,updatedAt,comments > tickets.json
```

Without `--limit`, `gh` exports 30 tickets at most. A pull request is refused, because `gh issue view` finds it by its number too. A file shows that a ticket is a pull request only when it holds `url`.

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
| `writes.comment`, `.labels`, `.close`, `.description` | What triage may write. Nothing reads these keys yet. |

The command refuses the whole config, with each problem and its path, for an unknown key, a move to a state that does not exist, a `waiting` that is no state or has no label, a state without a label that does not close, a value named `none`, a field without values, and two states or values with the same label. It also refuses a key that is there twice, where `1` and `"1"` are the same key, and a name that is blank or holds a control or bidirectional character. Labels are compared without case. Nothing uses `states`, `moves` and `writes` beyond the waiting check yet.

## What is refused

The agent answers with one JSON object that holds `fields` and nothing else, and for each field a list of choices with `value`, `reason` and `quote`. The command takes the last JSON object of the answer. When that object is broken, the answer is refused, also when a good object stands before it. An object inside a broken one does not count, and neither does one after a brace or a quotation mark in braces that is never closed. A refusal names such a brace. It prints a proposal only when all of this holds, and otherwise lists every problem:

- There is no key besides `fields`. A `state` in particular is refused, because code decides the state.
- Each field of the config is there, and there is no other field and no other value.
- The number of choices fits `choose`, `none` stands alone, and no value comes twice.
- Each choice has a reason and a quote, and the quote is in the title, the body or one comment of the ticket. Runs of white space count as one space. Characters that nobody sees, such as a zero-width space, do not count as text.
- A quote has at least 8 characters, or it is the whole title, body or comment.

The check of a quote shows that the words are in the ticket. It does not show that they support the choice. A person judges that.

A run also fails when the agent does not end within 10 minutes, ends with another code than 0 or reports an error, such as a used-up quota, also when it printed a proposal.

A ticket can be too long. The message with the skill, the fields and the ticket goes to the agent as one argument, so a message above 900,000 bytes is refused before the agent starts.

| Exit code | Meaning |
| --- | --- |
| 0 | A valid proposal. |
| 1 | Refused or failed. |
| 2 | Wrong usage, a config that cannot be used, or `REQUESTY_API_KEY` in the environment. |

## What leaves the machine

The title, the body and the text of each comment of the ticket go to the model host of the agent, together with the fields of the config and the skill. The agent may read the files of the copy of the repository and send them too. Authors and labels of the ticket are not sent.

The ticket is text from a stranger. It reaches the agent as one JSON value after a sentence that says it is data. A model can still follow an instruction in it. The sandbox limits what such an agent can do, and the check of the answer limits what gets printed. In text from the ticket and the agent, each control character and each invisible format character is printed as a space.
