---
title: Close a ticket or make it ready
description: How `hancrafted issue triage` finds with a script whether a ticket is solved, gone or ready for an agent, when it moves the ticket itself, what stops a move and what such a check cannot show. Read it before you switch the closing or ready part on or rely on a comment that shows a check.
type: product
---

# Close a ticket or make it ready

When a transition of the waiting state has a `guard`, `hancrafted issue triage` asks the agent for evidence beside the labels: scripts and quotes. Code [runs the scripts](../../../../docs/product/run-a-check.md), checks the quotes and concludes what is true of the ticket. The agent never names a state. It works on macOS only, and not on Linux or Windows.

## Config

| Key | What it holds |
| --- | --- |
| `states.<waiting>.transitions[].guard` | `solved`, `gone`, `ready` or `otherwise`: the conclusion of code under which triage proposes the state in `to`. Once one transition has a guard, each of the four stands on exactly one. No other state has one, and `to` is never the waiting state. The state that `solved` or `gone` leads to needs `closeAs`, the states of the other two must not have it, and `ready` needs the value `bug` in the field `type`. |
| `decisions` | Patterns of the files that hold decisions, such as `docs/decision-records/*.md`. The agent reads them to find what a wanted behaviour contradicts. |
| `prepare` | Commands that run in the copy of the commit before the agent and before the checks, such as `npm ci --ignore-scripts --no-audit --no-fund`. They run outside the sandbox and with a network, without a token in the environment, so give only commands that run no code of the commit. |

Without a `guard`, triage only labels a ticket, and `decisions` and `prepare` have no use.

One ticket of a [ticket file](triage-a-ticket.md#where-the-ticket-comes-from) gets the same evidence, checks and proposed state as a ticket of the tracker, but it never moves and nothing is recorded. A [list](use-triage-in-another-project.md#list-the-tickets) and the [score of the labels](score-the-labels.md) ask for labels only, also with guards: they do not send the prompt for evidence, prepare nothing, run no check and move nothing.

## What the agent offers

A second text, the prompt `packages/issue/assets/prompts/triage-evidence.md`, goes to the agent with the text that labels. It is no skill, because its checks need the command. Its answer holds `evidence` beside `fields`:

| Key | What it holds |
| --- | --- |
| `check` | `script` and `covers`, or `none` with the reason why no command can show it. |
| `gone` | A `quote` of the ticket that names a thing, and a `script` that shows that the thing is gone. |
| `wanted` | A `quote` that says the wanted behaviour, with the `source` `ticket` or a path of a file of the commit. |
| `contradiction` | The `path`, a `quote` and a `reason` of a decision that forbids the wanted behaviour. |
| `revert` | `easy` and a `reason`. |

The command refuses the whole answer for an unknown key, a quote that is not where its source says, a path outside the repository and a script of more than 200 lines or 20,000 characters. It also refuses a script with a carriage return, another control character, a character that nobody sees or a space other than the plain one and the tab, and names the line. Such a script would show something else than it runs.

A script ends with `exit 10` when its claim holds (solved, or gone) and with `exit 20` when it does not. It counts only when [both runs](../../../../docs/product/run-a-check.md#run-a-script) end with the same one of these codes and nothing was refused. Every other end, such as 0 or 1, makes it `unusable`. So does everything that the sandbox refuses, also when the script hides it: the network, a server on `localhost`, a question about a path in a closed folder, a program that runs as another user such as `ps`, or a lock of `multiprocessing` in `python3`. [Run a check](../../../../docs/product/run-a-check.md#what-a-script-can-use) says what else, and the skill tells the agent the main ones.

## What code concludes

The first line that fits counts:

| Conclusion | When |
| --- | --- |
| `solved` | The check says solved. |
| `gone` | The gone script says gone. |
| `ready` | The check says not solved, there is no gone script or it says that the thing is still there, the ticket is a bug, a line says the wanted behaviour, no decision contradicts it, the change is easy to revert, and neither the ticket nor the proposal says `security`, also not under the prefix of its field. A bug means that the proposal says `bug` and the ticket carries no other label of the field `type`. |
| `otherwise` | Everything else. The output and the comment name each condition of `ready` that is not met. |

Triage then proposes the state of the transition that has this conclusion as its `guard`. It moves the ticket itself only when that transition says `by: triage`.

## When triage moves the ticket

A move needs all of this: `--write`, its transition with `by: triage` in the config, its part on step 2, `writes.comment`, and `writes.close` or `writes.labels`. Otherwise the comment only proposes the state. A move to a state that closes closes the ticket with its reason. Another move adds the label of the state and removes the label of the waiting state.

These stop a move that the config allows. The output, the comment and `--json` give each reason:

- Triage closed this ticket before. It never closes a ticket twice, also not after a new `since`.
- The ticket, or any comment on it, is by somebody without write access. Triage then never moves it, on no step.
- The checked commit is not the newest commit of the default branch on GitHub, or GitHub does not tell it. The check runs on `HEAD` of your copy, so pull before you triage.
- A script does not fit whole into the comment, or it holds a name of this machine, a colour code or something that [the comment masks](#what-the-comment-masks), such as an IP address. A comment that cannot show what ran moves nothing.
- You took back a move of the same part that [counts for it](read-and-overrule-decisions.md#what-is-written-down), also one from before the present `since` or before a change of the bar: you reopened a ticket that triage closed or changed the reason of its closing, or, before it was closed, you removed its ready label or gave it another state, or you closed a ready ticket as not planned. The part then falls back to step 1, also when you closed the ticket again or gave the label back, until its bar is met by new proof and you lift it. [Lift a part again](read-and-overrule-decisions.md#lift-a-part-again) says which older moves count no more after that. The output and `summary` say which ticket it was. When GitHub does not show such a ticket, the part is held until it does, also after a new `since`. When nobody can tell whether a move that triage had begun is its own, the part is held until you set a new `since`.

While a [record](read-and-overrule-decisions.md#records) of this repository cannot be read, every part counts as step 1, so no ticket moves. The output and `--json` name the file.

To find a move that you took back, triage [reads the older tickets that changed](#what-triage-reads-of-older-tickets).

The order is: the note on this machine, the comment with the evidence, the labels of the fields, a second note that the move begins, then the move. When the comment or a label cannot be written, nothing moves. Just before the move, triage reads the ticket and the newest commit again. When anything changed except its own comment and labels, the state stays. Triage then rewrites its comment, so that it announces no move. The comment before a move says what triage decided, and that the state of the ticket shows whether it was done. So it stays true when the run dies before the move.

After the move, triage reads the ticket again:

| What GitHub shows | What happens |
| --- | --- |
| The ticket is closed with the right reason by the signed-in user, or it has the new label and no label of another state | The move is made. |
| Only somebody else closed the ticket, or only with another reason | It is not a move of triage, and the comment then announces none. |
| Nothing changed, and GitHub clearly refused the move | No move is recorded, and the run fails. |
| Only a part of the labels changed | The move is recorded as `half`, and the run fails. |
| Nothing changed, and GitHub gave no clear refusal | The move is recorded as `unknown`, and the run fails. It can still land. |

A ticket that carries the labels of two states is not triaged. A run that names it fails and says which labels it has. `--all` skips it with the same text and records that, so `summary` shows it too. Remove all but one of the labels.

### What triage reads of older tickets

To find what you took back, a run with `--write` lists the tickets once, with the time of the last change of each. It reads the events only of those tickets that it decided since the time from which [decisions count for the part](read-and-overrule-decisions.md#what-is-written-down), that changed after its last write and that it has not read since that change. It keeps them in the folder [`events/`](read-and-overrule-decisions.md#records). With 40 own moves of which 3 changed, these are 4 to 7 calls.

For a part of fields, it also reads the comments of a ticket that you seem to have confirmed or overruled, to see [whether the skill `triage-ticket` set the label](read-and-overrule-decisions.md#labels-that-the-skill-set). That is one call for the ticket and one for each author of a mark, once until the ticket changes. A ticket with marks by more than about 40 authors does not fit into one run. Nothing of it is kept then, so later runs do not get further either, and the part stays held until one `summary` reads the ticket.

For each ticket that it triages, a run asks GitHub at most 60 times, and at most 8 times at the same moment. Only a ticket on which more than 40 people wrote needs more, one call for each of them. When more older tickets changed than fit in, the part is held, the output says how many are still to be read, and the next run reads on. So a part on step 2 can need several runs before it acts when many tickets were decided. A fall that was found among those already read counts at once.

`summary` has no such limit. One `summary` reads each ticket with a record and all events that changed, and only `summary` counts the row of a `confirmed` bar. After many tickets changed, run it once, so that the next run with `--write` finds the events read.

The list holds the newest 3,000 tickets. An older one that triage decided costs one call in each run, because only its own reading tells when it changed. Its events are kept as those of the others. When these older tickets alone use up the calls of a run, a later run cannot read on either: the part stays held, also after a `summary`, and the output says how many tickets are the cause. Triage does not guess that they are unchanged, because it would then act on a ticket that you perhaps took back.

GitHub changes the time of the last change with each closing, reopening, label and comment. For a pull request that is linked to a ticket only after its closing this is not certain, so triage can miss such a late link.

## What the comment shows

The comment shows the conclusion, the proposed state with the reasons why it is only proposed, the commit that was checked with a link, each script with the last 2,000 characters of its output and its exit code when it is usable, and the quotes. For a ready ticket it tells the builder to hand the ticket back when the check still fails after three attempts.

- A script is shown as it ran, whole or not at all. When it holds something that the comment masks, the comment shows it with the placeholder, and nothing moves. A comment that is too long loses the reasons of the labels first, then the output, then the quotes. Only then "too long to show, see the record" stands in place of the scripts, and nothing moves.
- The output and the exit code of an `unusable` check go nowhere: not into the comment, the record, the terminal, `--json`, `summary` or the message of an agent. The script may have [read a secret of another process](../../../../docs/product/run-a-check.md#what-nobody-sees). Only the reason goes on. When the log of macOS shows something forbidden, the comment says only that, because the script chooses the names of the files and programs in the reason. The record, the terminal and `--json` show the whole reason, so read it before you pass it on.
- The scripts, their output and the texts of the agent are published only when everybody whose text the agent read may write. Otherwise the comment shows exit codes and quotes of the ticket, and the rest is in [the record](read-and-overrule-decisions.md#records).

### What the comment masks

This happens to every quote, every text of the agent, every script and every output, before the text is cut to its length. Colour codes, control characters and characters that nobody sees go first, so a value with one of them inside is found too. Then a placeholder replaces:

| Placeholder | What it replaces |
| --- | --- |
| `<home>`, `<host>`, `<user>` | The home folder, the host name and the user name of this machine. A name also counts beside an underscore or another sign that is no letter and no digit. A name with fewer than three characters stays, and so does one inside a label or a state of your config. |
| `<uuid>` | Every UUID that is written with its hyphens. |
| `<mac>` | Every MAC address with `:` or `-`, and longer rows of this form, such as a fingerprint. |
| `<ip>` | Every IPv4 address, and every IPv6 address with all its groups. A short IPv6 address with `::` counts when it starts like one in use (`2` or `3` and three more digits, `fc`, `fd`, `fe8` to `feb` or `ff`), or when it has at least three groups and one of them has four digits. A prefix length behind an address stays, and a port mostly too. `127.0.0.1`, `0.0.0.0` and `::1` stay, because they tell nothing. |

The mask looks only at the form, so it also replaces what tells nothing: a version of four numbers such as `1.2.3.4`, the number of a chapter such as `6.9.1.2`, a made-up UUID of a test, six pairs of digits with hyphens, or the part `2000::5` of a program. A time, a commit hash, a version of three numbers, `file.ts:12:3` and `::` between two names of code stay.

This is no guarantee. These still get into the comment:

- A value that is encoded, cut into parts or written in another form, such as a UUID without its hyphens or an IPv4 address with a control character inside it, which becomes a space.
- The serial number of the Mac. It has no form that a mask can know. The sandbox refuses the known ways to it, and there can be others.
- Everything else that a script prints: other paths, names of files, versions, the time, what stands in the files of the repository, and [what else tells which Mac this is](../../../../docs/product/run-a-check.md#what-tells-which-mac-this-is), such as your full name and the model.

The record, the terminal and `--json` show the texts without a placeholder, so look for such values before you pass them on.

## What a check cannot show

- A script can be wrong. Code checks that it ends the same way twice, not that it tests the ticket. A script that only says `exit 10` closes a ticket. Read the script in the comment.
- An agent that read a hostile ticket can write such a script on purpose.
- `trusted` means that no refusal was seen in two whole runs, and it is no guarantee. [Some acts never show](../../../../docs/product/run-a-check.md#what-nobody-sees), and a refusal can get lost in the log of macOS. In the last measurement, with one check at a time, [0 of 350 hidden attempts and all of 120 harmless checks were trusted](../../../../docs/decision-records/0004-how-a-check-is-trusted.md#what-was-measured).
- A good check can be `unusable`, because a line in the log that nobody can place counts against it, also when another program caused it. Two runs of `hancrafted` on one machine disturb each other in this way. Start one run at a time, and triage such a ticket again.
- One check takes about 4 seconds for a small project and 11 to 14 seconds for this repository, because it runs twice. A run is repeated when the log has a gap, at most three times in all. When the 10 minutes of a ticket end during a check, the script is ended with all its processes, the ticket fails and nothing is written. The command waits some seconds until the runner has removed them, before it ends or takes the next ticket.

## Before you switch closing or ready to step 2

All of this has to be true first. Code checks point 2 through the [`bar` of the part](read-and-overrule-decisions.md#where-each-part-stands), point 5, that `writes.comment` is on and that `since` is not in the future. The other points are yours:

1. You decided that a ticket may move on the result of a check without you. [The decision record](../../../../docs/decision-records/0004-how-a-check-is-trusted.md#consequences) says that the Maintainer confirms every such decision, so step 2 needs a new decision there.
2. `hancrafted issue summary --model <name>` shows `met: written down on <time>` for the part. In this repository closing needs 20 tickets confirmed in a row. Ready needs 10 of them and both bars of [the score of the checks](score-the-checks.md), which costs 82 agent runs for the whole set. The 20 runs of `--bugs` meet no bar. You read the scripts of the confirmed tickets.
3. `since` is the present moment in UTC, as `date -u +%Y-%m-%dT%H:%M:%SZ` prints it, and later than that time.
4. `writes.comment` is `true`, and everybody who can read the tracker may read what [the comment shows](#what-the-comment-shows).
5. For ready, the label exists on GitHub, and the parts in its `after` are on step 2.
6. One person starts the runs, on one machine, one at a time, from an up-to-date copy of the default branch. The records of another machine are not known here, and neither is what its parts have earned.

After the switch, look at each ticket that triage closes, and at every fifth ready ticket that `summary` marks. One move that you take back makes the part fall back, and then it needs new proof and a new `since`.

After a run that stopped or failed, wait 10 minutes before you act on its ticket by hand. Its move can still land in that time. An act that looks like that move, by the user that triage uses, is then `unknown`: it counts neither for nor against the part, and it holds the part until you set a new `since`. An act by another login counts as that person's.
