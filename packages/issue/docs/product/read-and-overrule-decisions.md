---
title: Read and overrule decisions
description: Where `hancrafted issue triage` records its decisions, what `hancrafted issue summary` shows of them and of each part, how you confirm or overrule a proposal on GitHub, and how a part is switched on, falls back and is lifted again.
type: product
---

# Read and overrule decisions

```sh
hancrafted issue summary
hancrafted issue summary --since 2026-12-01 --json
hancrafted issue summary --offline
```

`summary` first shows [where each part stands](#where-each-part-stands). Then it shows for each ticket its newest run: the outcome with its reasons, the labels of the ticket now, the tokens and the duration. Below it stands the newest decision with a proposal: the proposal, the evidence and a verdict for each part. When that decision is from an earlier run, it has its own time, tokens and duration, so a run that failed, was skipped or was dropped hides nothing. The evidence names the result of the check, its exit code, the proposed state and each condition of `ready` that is not met, or `none` for a decision without evidence. Below, it names each own move that you undid and each part that is held back, and it marks every fifth ticket that triage made ready by itself since `since`, so that you look at it. A move that landed counts, also when its run did not know that. The marks stay when the part goes back to step 1. A move of a run that died before it recorded a decision has its own line with its verdict.

| Option | What it does |
| --- | --- |
| `--since <date>` | Only tickets whose newest run is from this date or later. A date without a time starts at midnight UTC. |
| `--offline` | Does not read the tracker. Labels and verdicts are then unknown. |
| `--agent`, `--model`, `--effort` | The run that the parts are judged for, as with `triage`. With none of them, `summary` takes those of the newest recorded run. |
| `--config <file>` | Names another config. The config says which repository and which labels count. |
| `--json` | Prints one object with `offline`, `version`, `parts`, `held`, `tickets` and `unreadable`. `parts` holds what the first lines of the text say. `held` has one text for each part that counts lower than the config says. `decisions` of a ticket holds every decision with a proposal and its verdicts, oldest first, and `unfinishedMoves` holds each move without a decision. `why` gives the reason of an `unknown` closing or ready verdict. |

## Records

Each run that reaches the agent writes one JSON file, also without `--write`. With `--all`, so does a ticket that is skipped because of its author and one that fails before its agent starts. A named ticket that is refused before the agent starts gets no record, and neither does a ticket that is skipped as already triaged, as not waiting any more or as a pull request.

The files are outside the repository, in a folder that no system cleans up:

| System | Folder |
| --- | --- |
| macOS | `~/Library/Application Support/hancrafted/issue/<owner>--<name>/` |
| Linux | `$XDG_DATA_HOME/hancrafted/issue/<owner>--<name>/`, or below `~/.local/share` |
| Windows | `%LOCALAPPDATA%\hancrafted\data\issue\<owner>--<name>\` |

`HANCRAFTED_DATA_DIRECTORY` names another folder instead of the one that ends in `hancrafted` or `data`. It takes an absolute path: with a relative one, `hancrafted` runs no command.

- **`decisions/`:** one file for each decision. It holds an ID, the time, the ticket, a hash of the title, the body and the comments that were sent, how many comments were left out, the agent, model and effort, hashes of the skill and the config, the step of each part, the proposal or the reasons why there is none, what the sandbox refused, the [evidence with its results](close-and-ready-a-ticket.md), what was written, the duration and the usage that the agent reported. `modelAnswered` is `false` when the run failed before the model said anything, such as with a missing sign-in, and then the failure says nothing about the model. It is missing when no agent was to start or when nobody can tell. When the command could not find out which labels it set, `written.labels` is `unknown`.
- **`intents/`:** the note before a write, one file for each run that was about to set labels, with the ID of its decision, the time, the ticket, the labels and the move with the agent, model, effort and hashes of the skill and the fields. It is saved before the first write. A second file, whose name ends in `-begun`, is saved just before the move is sent. Without it, triage takes no closing or ready label for its own.
- **`scores/`:** the results of [`hancrafted issue score labels`](score-the-labels.md#result-and-report). `summary` and `triage --write` read them for the bar of a part.

No file in `decisions/` or `intents/` is changed after it is saved. One that cannot be read is named, and no label is set on any ticket until you repair or remove it. A run with `--write` fails because of it only when a label was to be written. Without a record, triage takes its own labels for yours.

The files are on one machine. Another machine does not know them, so it triages a ticket again and cannot tell which labels triage set.

## Where each part stands

A part acts by itself only while its measured quality holds. The config says what that means with `bar`:

```yaml
parts:
  labels: { fields: [type, domain], step: 1, bar: { score: labels, keeps: { of: 40, least: 36 } } }
  concern: { fields: [concern], step: 1, bar: { confirmed: 10 } }
```

| Key of `bar` | What has to hold |
| --- | --- |
| `score` | `labels` or `checks`: the newest such score of this version before `since`, on the set of today, met its own bar. |
| `confirmed` | That many tickets of this version were confirmed in a row, before `since`. |
| `keeps` | `of` and `least`: of the newest `of` decisions, at least `least` are not overruled. Without `keeps`, one overruled decision is enough to fall back. |

A part behaves as on step 2 only when the config says `step: 2`, the bar was met before `since`, nothing since `since` breaks it, and every part in its `after` counts as step 2 too. Otherwise the run behaves as on step 1, the output and `summary` say why, and the comment on the ticket does not change. Triage never changes the config.

A version is the agent, the model, the effort, the skills and `fields`. `step`, `since` and `bar` are not part of it. A run without `--model`, or with `auto`, has no known model and never acts on step 2. A result with another set, or one that is partial, stopped, incomplete or from a stand-in, earns nothing.

No command of this release measures `checks`, so `ready` with `score: checks` reads `not measured`.

### Switch a part on

1. Give the part a `bar`.
2. For `score: labels`, run [`hancrafted issue score labels`](score-the-labels.md) with the agent, model and effort that you will use.
3. For `confirmed`, work with the part on step 1 until `summary --model <name>` shows enough tickets in a row.
4. Set `step: 2` and `since` to the present moment in UTC, as `date -u +%Y-%m-%dT%H:%M:%SZ` prints it.
5. Run `triage` with the same `--agent`, `--model` and `--effort`.

### Lift a part again

A part that fell back stays so until you set a new `since`. The bar has to be met before that new `since`:

- When a decision or a move was overruled, a score that still meets the bar is enough, and a `confirmed` bar needs its row again.
- When the version changed, such as with another model or a changed skill, a new result of the new version is needed, and then a new `since`. A new result alone lifts nothing, and a new `since` alone does not either.

### What the summary says

```text
The steps are judged for copilot, the model x and the default effort.
labels behaves as on step 1, because a decision on ticket 12 was overruled since 2026-12-30T10:00:00Z
  bar: the label score of this version, and at most 4 of the last 40 overruled
  label score: type 37 of 40, domain 36 of 40, needs 36
  overruled since 2026-12-30T10:00:00Z, type: 5 of 12, at most 4
  overruled since 2026-12-30T10:00:00Z, domain: 0 of 12, at most 4
closing is on step 1, as the config says
  bar: 20 tickets confirmed in a row
  confirmed: 12 of 20 in a row
```

- **The first line of a part** says the step that counts now, and, when it is lower than the config says, every reason.
- **`bar`** is the config in words.
- **`label score: type 37 of 40 ... needs 36`** is the newest score of this version on the set of today: the cases that are right for each field, and the number that the bar of the set needs. `not measured` means that no such score exists.
- **`confirmed: 12 of 20 in a row`** counts the newest tickets of this version that are confirmed, up to the first one that is overruled or cannot be read. Open and unknown tickets are left out. `confirmed: unknown` means that the verdicts cannot be read, such as with `--offline`, or that the model is not known. It never means 0.
- **`overruled since <since>, type: 5 of 12, at most 4`** shows for a part with `keeps` how many of the newest judged decisions since `since` were overruled, for each field.
- **`note:`** says for a part on step 1 why it could not be switched on as it stands.

One ticket counts once for each part, also when it was triaged several times: as overruled when any of its decisions since `since` is, else by its newest one. A decision made before `since` that you overrule later does not count against the time after it. A ticket that a pull request or a commit solved counts for nothing.

## Confirm or overrule

You work on GitHub as usual. `summary` reads the labels and the state and derives the verdict each time. A ticket has left the waiting state when it is closed or no longer carries the label of that state. For each field of a decision, the first line that fits counts:

| What you see | Verdict |
| --- | --- |
| The decision proposes an empty list, so no value and not `none` | no verdict |
| The decision proposes labels, and a label is gone that triage set in this run or an earlier one | `overruled` |
| The decision proposes labels, and a label is gone that triage perhaps set in this run or an earlier one | `unknown` |
| No label of the field | `open`; a proposed `none` is `confirmed` when the ticket has left the waiting state with a `type` label |
| Only labels that triage set, in any run | `open` while the ticket waits; then `confirmed` when they are the proposed ones, else `overruled` |
| A label that you chose | `confirmed` when the labels of the field are exactly the proposed ones, else `overruled` |

- Triage never overrules itself: when a later run proposes something else and nobody touched the label, the label stays and the verdict stays `open`.
- When you remove or replace a label of triage, the decision that set it is `overruled`. A later decision that proposes what you chose is `confirmed`. When you left the field without a label, a later `none` is judged as a proposed `none`, and a later empty list gets no verdict.
- Such a later decision agrees with you. From then on, a label that is gone counts only against a decision that proposes it again.
- Triage perhaps set a label when its run ended before it recorded what it wrote, or when GitHub gave no clear answer and the label was not there right after. It can still land later. A label that is there then counts as set by triage. One that is not there is not set again, and `summary` lists it as `unknown whether triage set it`. Set the label yourself when it is right.
- A run that did not record its end shows as `unfinished`. That can also be a run that is still going on.
- A part is `overruled` when one of its fields is, else `unknown`, else `open`, else `confirmed`.

The closing and ready parts have their own lines:

| Decision | What you did after it | Verdict |
| --- | --- | --- |
| Proposed closing | Closed the ticket as proposed | `confirmed` |
| Proposed closing as completed | A pull request or a commit closed it after the decision, or you closed it after a linked pull request was merged | `unknown`, because the ticket was perhaps not solved before |
| Proposed closing | Gave the ticket another state, closed it with the other reason, or reopened it after it was closed as proposed | `overruled` |
| Proposed ready | Gave the ticket the label, also when you built and closed it as completed since then | `confirmed` |
| Proposed ready | Gave it another state, closed it without the label or as not planned, or took the label back | `overruled` |
| Own closing | Reopened the ticket, or changed the reason of the closing | `overruled`, also when you close it again later |
| Own ready move | Closed the ticket as completed. The label may go afterwards. | `confirmed` until you reopen it |
| Own ready move | Closed it as not planned, or removed the label or gave another state before it was closed | `overruled` |
| Any | Closed the ticket as a duplicate, or without a reason that GitHub tells | `unknown` |
| Own move | Triage moved the ticket only by half, or does not know whether the move landed and GitHub shows none, or a run ended before it knew whether it made the move | `unknown` |
| Any | None of these | `open` |

- `overruled` stays. One act of yours that overrules a decision counts whatever comes later: a move of triage, or your own closing as proposed. `unknown` counts for nothing.
- The order of the acts counts, as GitHub gives it. A closing before the ready label of triage confirms nothing.
- A move of triage never confirms or overrules a decision. After a later move of triage, what you do can still overrule an earlier decision, but no longer confirm it.
- A pull request that GitHub does not link to the ticket is not found. When you close a ticket by hand after such a merge, the closing counts as `confirmed`.
- Triage and you often use the same GitHub user. Triage knows its own moves by its records and by the times of GitHub, not by the user. When a run died or GitHub gave no answer, a move can still land in the next 10 minutes. An act in that time that looks like the move is `unknown`, also with your own user, because nobody can tell whose it is. It confirms and overrules nothing, and it holds the part until you set a new `since`. So wait 10 minutes before you act on such a ticket.
- The clock of your machine and the clock of GitHub can differ. Triage therefore takes the times of GitHub wherever it has them, and with a clock that is minutes off, those 10 minutes and `since` are off by the same time.

To overrule triage, remove or replace the label, or reopen the ticket. A later run does not set the label again and never closes that ticket again.
