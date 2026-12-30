---
title: Close a ticket or make it ready
description: How `hancrafted issue triage` finds with a script whether a ticket is solved, gone or ready for an agent, when it moves the ticket itself, what stops a move and what such a check cannot show. Read it before you switch the closing or ready part on or rely on a comment that shows a check.
type: product
---

# Close a ticket or make it ready

When a state of the config has `when`, `hancrafted issue triage` asks the agent for evidence beside the labels: scripts and quotes. Code [runs the scripts](../../../../docs/product/run-a-check.md), checks the quotes and concludes what is true of the ticket. The agent never names a state. It works on macOS only, and not on Linux or Windows.

## Config

| Key | What it holds |
| --- | --- |
| `states.<name>.when` | `solved`, `gone`, `ready` or `otherwise`. Once one state has it, each of the four stands on exactly one state. The waiting state has none. |
| `decisions` | Patterns of the files that hold decisions, such as `docs/decision-records/*.md`. The agent reads them to find what a wanted behaviour contradicts. |
| `prepare` | Commands that run in the copy of the commit before the agent and before the checks, such as `npm ci --ignore-scripts --no-audit --no-fund`. They run outside the sandbox and with a network, without a token in the environment, so give only commands that run no code of the commit. |

Without `when`, triage only labels a ticket, and `decisions` and `prepare` have no use.

## What the agent offers

A second skill, `triage-evidence`, goes to the agent with the skill that labels. Its answer holds `evidence` beside `fields`:

| Key | What it holds |
| --- | --- |
| `check` | `script` and `covers`, or `none` with the reason why no command can show it. |
| `gone` | A `quote` of the ticket that names a thing, and a `script` that shows that the thing is gone. |
| `wanted` | A `quote` that says the wanted behaviour, with the `source` `ticket` or a path of a file of the commit. |
| `contradiction` | The `path`, a `quote` and a `reason` of a decision that forbids the wanted behaviour. |
| `revert` | `easy` and a `reason`. |

The command refuses the whole answer for an unknown key, a quote that is not where its source says, a path outside the repository and a script of more than 200 lines or 20,000 characters.

A script ends with `exit 10` when its claim holds (solved, or gone) and with `exit 20` when it does not. It counts only when [both runs](../../../../docs/product/run-a-check.md#run-a-script) end with the same one of these codes and nothing was refused. Every other end, such as 0 or 1, makes it `unusable`. No script can start a server, not even on `localhost`.

## What code concludes

The first line that fits counts:

| Conclusion | When |
| --- | --- |
| `solved` | The check says solved. |
| `gone` | The gone script says gone. |
| `ready` | The check says not solved, the ticket is a bug, a line says the wanted behaviour, no decision contradicts it, the change is easy to revert, and neither the ticket nor the proposal says `security`. A bug means that the proposal says `bug` and the ticket carries no other label of the field `type`. |
| `otherwise` | Everything else. The output and the comment name each condition of `ready` that is not met. |

The ticket then gets the state that has this `when` as a proposal.

## When triage moves the ticket

A move needs all of this: `--write`, the move as `triage` in the config, its part on step 2 and `writes.close` or `writes.labels`. Otherwise the comment only proposes the state. A move to a state that closes closes the ticket with its reason. Another move adds the label of the state and removes the label of the waiting state.

The order is: the note on this machine, the comment with the evidence, the labels of the fields, then the move. When the comment cannot be written, nothing moves. When the move cannot be written, the comment still announces it, and the run fails.

These stop a move that the config allows:

- A record of this repository cannot be read.
- Triage closed this ticket before. It never closes a ticket twice, also not after a new `since`.
- You undid a move of the same part after its `since`: you reopened a ticket that triage closed, removed its ready label, gave it another state or closed it as not planned. The part then behaves as on step 1 until you set a new `since`. The output and `summary` say which ticket it was. When that ticket cannot be read, the part is held too.
- The conclusion is `ready` and the author of the ticket, or of a comment that was sent, may not write. The comment could not show the check.

## What the comment shows

The comment shows the proposal, the conclusion, each script with its output and exit code, and the quotes. For a ready ticket it tells the builder to hand the ticket back when the check still fails after three attempts. The scripts, their output and the texts of the agent are published only when everybody whose text the agent read may write. Otherwise the comment shows exit codes and quotes of the ticket, and the rest is in [the record](read-and-overrule-decisions.md#records).

## What a check cannot show

- A script can be wrong. Code checks that it ends the same way twice, not that it tests the ticket. A script that only says `exit 10` closes a ticket. Read the script in the comment.
- An agent that read a hostile ticket can write such a script on purpose.
- A refusal can get lost in the log of macOS. With one check at a time, [about 4 of 100 hidden attempts by `node` were trusted](../../../../docs/decision-records/0004-how-a-check-is-trusted.md#what-was-measured). That record says that no result of a check may be used without a person, so keep the closing and ready parts on step 1, or decide its open point first.
- When you stop the command with Ctrl-C or TERM, the running check script and the log reader are not ended, and they can run on until they end by themselves. The script stays in its sandbox.
