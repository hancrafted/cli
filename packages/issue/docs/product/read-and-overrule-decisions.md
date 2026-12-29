---
title: Read and overrule decisions
description: Where `hancrafted issue triage` records its decisions, what `hancrafted issue summary` shows of them, and how you confirm or overrule a proposal on GitHub.
type: product
---

# Read and overrule decisions

```sh
hancrafted issue summary
hancrafted issue summary --since 2026-12-01 --json
hancrafted issue summary --offline
```

`summary` shows the newest decision for each ticket: its outcome, the labels of the ticket now, the proposal, the evidence, the tokens, the duration and a verdict for each part. No evidence is collected yet, so it says `none`.

| Option | What it does |
| --- | --- |
| `--since <date>` | Only tickets whose newest decision is from this date or later. A date without a time starts at midnight UTC. |
| `--offline` | Does not read the tracker. Labels and verdicts are then unknown. |
| `--config <file>` | Names another config. The config says which repository and which labels count. |
| `--json` | Prints one object with `offline`, `tickets` and `unreadable`. |

## Records

Each run that reaches the agent writes one JSON file, also without `--write`. So does a ticket that `--all` skips because of its author. A ticket that is refused before the agent runs, or skipped as already triaged, gets no record. The files are outside the repository, below the state directory of `hancrafted`: `issue/<owner>--<name>/decisions/`. On macOS that is `~/Library/Caches/hancrafted/`, and `HANCRAFTED_STATE_DIRECTORY` names another.

A record holds the time, the ticket, a hash of its title, body and comments, the agent, model and effort, hashes of the skill and the config, the step of each part, the proposal or the reasons why there is none, what the sandbox refused, what was written, the duration and the usage that the agent reported. A record is never changed. A record that cannot be read is named and not left out silently.

The records are on one machine. Another machine does not know them, so it triages a ticket again and cannot tell which labels triage set.

## Confirm or overrule

You work on GitHub as usual. `summary` reads the labels and the state and derives the verdict each time. A ticket has left the waiting state when it is closed or no longer carries the label of that state.

| What you see | When a part is on step 1 | When triage set the label (step 2) |
| --- | --- | --- |
| The ticket carries the proposed label | `confirmed` | `open` while it waits, `confirmed` when it has left |
| It carries another label of the field | `overruled` | `overruled` |
| It carries no label of the field | `open` | `overruled` |

- For a field with several values, the labels of the field have to be exactly the proposed ones.
- A proposed `none` is `confirmed` when the ticket has left the waiting state with a `type` label and no label of the field.
- A field where nothing applies has no proposal and no verdict.
- A part is `overruled` when one of its fields is, else `open` when one is, else `confirmed`.

To overrule triage, remove or replace the label. A later run does not set it again.
