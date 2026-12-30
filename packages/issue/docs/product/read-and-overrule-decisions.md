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

`summary` first shows [where each part stands](#where-each-part-stands). Then it shows for each ticket its newest run: the outcome with its reasons, the labels of the ticket now, the tokens and the duration. Below it stands the newest decision with a proposal: the proposal, the evidence and a verdict for each part. When that decision is from an earlier run, it has its own time, tokens and duration, so a run that failed, was skipped or was dropped hides nothing. The evidence names the result of the check, its exit code when it is usable, the proposed state and each condition of `ready` that is not met, or `none` for a decision without evidence. Below, it names each own move that you undid and each part that is held back, and it marks every fifth ticket that triage made ready by itself since `since`, so that you look at it. A move that landed counts, also when its run did not know that. The marks stay when the part goes back to step 1. A move of a run that died before it recorded a decision has its own line with its verdict.

| Option | What it does |
| --- | --- |
| `--since <date>` | Only tickets whose newest run is from this date or later. A date without a time starts at midnight UTC. |
| `--offline` | Does not read the tracker. Labels and verdicts are then unknown. |
| `--agent`, `--model`, `--effort` | The run that the parts are judged for, as with `triage`. With none of them, `summary` takes those of the newest recorded run. |
| `--config <file>` | Names another config. The config says which repository and which labels count. |
| `--json` | Prints one object with `offline`, `version`, `parts`, `held`, `tickets` and `unreadable`. `parts` holds what the first lines of the text say. `held` has one text for each part that counts lower than the config says. `decisions` of a ticket holds every decision with a proposal and its verdicts, oldest first, and `unfinishedMoves` holds each move without a decision. `why` gives the reason of an `unknown` closing or ready verdict, and of one that rests on [labels of the skill](#labels-that-the-skill-set). |

## Records

Each run that reaches the agent writes one JSON file, also without `--write`. With `--all`, so does a ticket that is skipped because of its author and one that fails before its agent starts. A named ticket that is refused before the agent starts gets no record, and neither does a ticket that is skipped as already triaged, as not waiting any more or as a pull request. The records are a log: they decide no label and [no skip](triage-a-ticket.md#tickets-that-did-not-change). `summary`, the verdicts and [where each part stands](#where-each-part-stands) read them, and triage never closes a ticket again that they say it closed.

The files are outside the repository, in a folder that no system cleans up:

| System | Folder |
| --- | --- |
| macOS | `~/Library/Application Support/hancrafted/issue/<owner>--<name>/` |
| Linux | `$XDG_DATA_HOME/hancrafted/issue/<owner>--<name>/`, or below `~/.local/share` |
| Windows | `%LOCALAPPDATA%\hancrafted\data\issue\<owner>--<name>\` |

`HANCRAFTED_DATA_DIRECTORY` names another folder instead of the one that ends in `hancrafted` or `data`. It takes an absolute path: with a relative one, `hancrafted` runs no command.

- **`decisions/`:** one file for each decision. It holds an ID, the time, the ticket, a hash of the title, the body and the comments that were sent, how many comments were left out, the agent, model and effort, hashes of the skill and the config, the step of each part, the proposal or the reasons why there is none, what the sandbox refused, the [evidence with its results](close-and-ready-a-ticket.md), what was written, the duration and the usage that the agent reported. `modelAnswered` is `false` when the run failed before the model said anything, such as with a missing sign-in, and then the failure says nothing about the model. It is missing when no agent was to start or when nobody can tell. When the command could not find out which labels it set, `written.labels` is `unknown`.
- **`intents/`:** the note before a write, one file for each run that was about to set labels, with the ID of its decision, the time, the ticket, the labels and the move with the guard of its transition and with the agent, model, effort and hashes of the skill and the fields. A record from before holds the guard as `when` and is read the same. It is saved before the first write. A second file, whose name ends in `-begun`, is saved just before the move is sent. Without it, triage takes no closing or ready label for its own.
- **`scores/`:** the results of [`hancrafted issue score labels`](score-the-labels.md#result-and-report) and, with names that begin with `checks-`, of [`hancrafted issue score checks`](score-the-checks.md#result-and-report). `summary` and `triage --write` read them for the bar of a part.
- **`standings/`:** [when a part met its bar and when it fell back](#what-is-written-down).
- **`events/`:** one file for each ticket whose closings, reopenings and labels `summary` or `triage --write` read, with the time of its last change. GitHub is asked again only after the ticket changed. A file that is broken or has another format is ignored, so you can delete this folder at any time.
- **`skill-acts/`:** the same for the labels that [the skill `triage-ticket`](#labels-that-the-skill-set) named in its comments. You can delete it at any time too.

No file in `decisions/`, `intents/` or `standings/` is changed after it is saved. One that cannot be read is named, and every part counts as step 1 until you repair or remove it, so no label is set on any ticket and no ticket moves. The run does not fail because of it. Without a record, the verdicts take the labels of triage for yours.

The files are on one machine. Another machine does not know them, so it cannot tell which labels triage set or whether triage closed a ticket before.

## Where each part stands

A part acts by itself only after its measured quality met a bar and you then switched it on. Once it fell back, it never lifts itself. The config says with `bar` what it has to meet:

```yaml
parts:
  labels: { fields: [type, domain], step: 1, bar: { score: labels, keeps: { of: 40, least: 36 } } }
  concern: { fields: [concern], step: 1, bar: { confirmed: 10 } }
```

| Key of `bar` | What has to hold |
| --- | --- |
| `score` | `labels` or `checks`: the newest such score of this version, on the set of today, met its own bar. After that, one score that misses it is enough to fall back, also when a later one meets it. |
| `confirmed` | That many tickets of this version were confirmed in a row. |
| `keeps` | `of` and `least`: of the newest `of` decisions since the bar was met, at least `least` are not overruled. Without `keeps`, one overruled decision is enough to fall back. |

A version is the agent, the model, the effort, the skills and `fields`. `step`, `since` and `bar` are not part of it. A run without `--model`, or with a name that lets somebody else choose the model, has no known model and never acts on step 2. A name is known only when it holds a digit and no part of it is `latest`, `auto` or `default`. A digit in brackets does not count. So `claude-sonnet-5.5` is known, and `sonnet`, `sonnet[1m]`, `gpt` and `claude-sonnet-latest` are not.

A result with another set or another message, or one that is partial, stopped, incomplete or from a stand-in, earns nothing. A result whose file cannot be read is named with its path, and until you repair or remove it every part with that `score` counts as step 1. Of two results of the same moment, the one that missed counts.

`score: labels` is met when every field reaches the bar of [the set of the labels](score-the-labels.md). `score: checks` is met when [both bars of the check score](score-the-checks.md#the-two-bars) are met by a run over the whole set. A run with `--bugs` or `--only` never meets it.

### What is written down

The folder `standings/` beside the [records](#records) holds one file for each time that a part met its bar and for each time that it fell back:

- **`earned`:** the part, the time, the version, a hash of the bar, a hash of the set for a bar with a `score`, and the proof: the time and the numbers of the score, and the tickets of the row. It is written when all that the bar needs was read and is met, once for each version, bar and set. A `summary` writes it for every bar. `triage --write` and both `hancrafted issue score` commands write it only for a bar without `confirmed`, because they do not count a row.
- **`fallen`:** the part, the time, the version and the reason. It is written as soon as a run or a `summary` sees that something broke what the part had earned, and before that run does anything else. This concerns a part that acts by itself, and a part that met only another bar or another set before. Both `hancrafted issue score` commands also look for it, on every step, [before they start an agent](#lift-a-part-again).

A part acts as on step 2 only when all of this is true:

- The config says `step: 2`, and every part in its `after` counts as step 2 too.
- `standings/` says `earned` for this version, bar and set, by proof from after the last fall.
- That entry is older than `since`, so you switched the part on after you could see that the bar was met.
- No fall is newer than its proof, and everything that this answer needs could be read. Decisions count from the first `earned` of this version after the last fall, whatever bar and set that entry has: for a bar without `confirmed` from the start of the score that is its proof, and for a bar with `confirmed` from the time of the entry, because the row already takes in what you overruled before.

Otherwise the run behaves as on step 1. The output and `summary` give the first reason that you can act on, and the comment on the ticket does not change. Triage never changes the config.

What cannot be read is no fall. Such a ticket holds only the part that it concerns, and only until it can be read again. A ticket that was deleted can never be read again: remove its files from `decisions/` and `intents/`. A record or a file in `standings/` that cannot be read holds every part.

A run looks at the parts once, before it writes. When a second process writes a fall down after that look, the run still finishes the one ticket that it has begun.

The entries hold for one machine. On another machine, or when the folder is lost, every part counts as step 1 until its bar was seen as met there and you set a new `since`. A lost folder also forgets the falls. For a bar with only a `score`, what you overruled since the start of that score still counts.

### Switch a part on

1. Give the part a `bar`.
2. For a `score`, run [`hancrafted issue score labels`](score-the-labels.md) or [`hancrafted issue score checks`](score-the-checks.md) with the agent, model and effort that you will use. For `checks` that is the whole set: [82 agent runs](score-the-checks.md#what-it-costs) in this repository. The 20 runs of `--bugs` meet no bar.
3. For `confirmed`, work with the part on step 1, with the same `--agent`, `--model` and `--effort` as later, until enough tickets are confirmed in a row.
4. Run `hancrafted issue summary` with the same `--agent`, `--model` and `--effort`. It has to show `met: written down on <time>` for the part.
5. For `closing` and `ready`, first go through [what else has to be true](close-and-ready-a-ticket.md#before-you-switch-closing-or-ready-to-step-2). [Decision record 0004](../../../../docs/decision-records/0004-how-a-check-is-trusted.md#consequences) asks for a new decision before a ticket moves without you.
6. Set `step: 2` and `since` to the present moment in UTC, as `date -u +%Y-%m-%dT%H:%M:%SZ` prints it. It has to be later than the time in step 4. What you overrule of the decisions that [count for the part](#what-is-written-down) makes it fall back, also when that was before `since`.
7. Run `triage --write` with the same `--agent`, `--model` and `--effort`.

A part on step 2 can need several runs before it acts when many tickets were decided, because [one run reads only so many of them](close-and-ready-a-ticket.md#what-triage-reads-of-older-tickets) and holds the part until it read all. One `summary` reads them all.

A change of the `bar`, of the set of a score or of the version needs steps 2 to 6 again. After a change of the bar or the set, decisions that you overruled before still count, also when no run saw them: the new bar needs proof that is newer than the time when you overruled them. When you go back to a version and a bar that are written down as met and did not fall since, the part acts again with the `since` that it has.

### Lift a part again

A part that fell back stays on step 1, also when you give a label back, when newer decisions are right, or when you only set a new `since`. This also holds for a fall that no run saw before you set the new `since`, because every run looks back to the time from which [decisions count](#what-is-written-down). A change of the bar or of the set in between changes nothing about that. The part needs new proof first.

A fall counts from the time when a run sees it, not from the time when you overruled the decision. So **run `summary` before you pay for a new score**: a score that started before the fall was seen counts for nothing. For a run that can meet a bar, `hancrafted issue score labels` and `hancrafted issue score checks` also look for themselves before they start an agent. They write each fall down first, so the score that follows is newer. They start no agent and end with code 2 while nobody can tell whether a part with that `score` fell back, such as when a ticket or a record cannot be read. The same holds for `--continue` when every part with that `score` fell back after the result was started.

1. Meet the bar again by proof from after the fall. A bar with a `score` needs a score that started after the fall, also when the fall had another reason. That is a new paid run of `hancrafted issue score labels` or, for `score: checks`, of `hancrafted issue score checks` over the whole set. A bar with `confirmed` needs a full row of tickets whose confirmation came after the fall. For a field that is the last change of one of its labels. For a decision that you overruled by a label, a label that triage set later is no act of yours, so the time of your own last change counts. Triage knows its labels by its records and by the times of GitHub. When they do not say for sure that triage set one, it counts as your act. A label that you set in the seconds in which triage writes the same one counts as triage's. A confirmation counts only when GitHub shows it more than 2 seconds after the newest overruling.
2. Run `summary` until it shows `met: written down on <time>` for the part again.
3. Set a new `since`.

After that, only decisions that [count for the new proof](#what-is-written-down) can make the part fall back. A move that triage made before the last fall and that you undo after the part was lifted causes no fall, because the new proof is newer than that fall.

A part that is only held needs no new proof. When [nobody can tell who made a move](#confirm-or-overrule), a new `since` is enough. When a ticket or a record could not be read, a new `since` changes nothing. The part acts again as soon as it can be read and shows no fall. When [more tickets changed than one run may read](close-and-ready-a-ticket.md#what-triage-reads-of-older-tickets), the next runs read on, and one `summary` reads all of them.

### What the summary says

```text
The steps are judged for copilot, the model claude-sonnet-5.5 and the default effort.
labels behaves as on step 1, because it fell back on 2026-12-30T10:05:06.000Z: type: 5 of the last 12 decisions were overruled since 2026-11-30T09:12:00.000Z, more than 4. It needs a label score that starts after that and meets its bar, and then a new since
  bar: the label score of this version, and at most 4 of the last 40 overruled
  met: not written down for this version, bar and set
  last fall: 2026-12-30T10:05:06.000Z, type: 5 of the last 12 decisions were overruled since 2026-11-30T09:12:00.000Z, more than 4
  label score: type 37 of 40, domain 36 of 40, needs 36
  the label score sends the triage skill alone; triage sends the evidence prompt with it
  overruled since 2026-12-01T00:00:00Z, type: 5 of 12, at most 4
  overruled since 2026-12-01T00:00:00Z, domain: 0 of 12, at most 4
closing is on step 1, as the config says
  bar: 20 tickets confirmed in a row
  met: not written down for this version, bar and set
  confirmed: 12 of 20 in a row
```

- **`Unreadable record <file>`** stands before everything else for each file in `decisions/`, `intents/` or `standings/` that cannot be read.
- **The first line of a part** says the step that counts now, and, when it is lower than the config says, the first reason that you can act on.
- **`bar`** is the config in words.
- **`met`** says when `standings/` got the entry that counts now. `earned` in `--json` holds that time, or `null`.
- **`last fall`** is the newest fall of this version. It stays after the part was lifted. `fallen` in `--json` holds its `at` and `why`, or `null`.
- **`label score: type 37 of 40 ... needs 36`** is the newest score of this version on the set of today: the cases that are right for each field, and the number that the bar of the set needs. `not measured` means that no such score exists.
- **`check score:`** with a text such as `4 of 5 bugs with 3 of 3 checks right, needs 4; 0 of 44 scripts hold on the old code, at most 0` is the same for a part with `score: checks`.
- **`the label score sends the triage skill alone ...`** stands there when a transition of the config has a `guard`. [Score the labels](score-the-labels.md#what-a-score-does-not-measure) says why that is accepted.
- **`confirmed: 12 of 20 in a row`** counts the newest tickets of this version that are confirmed, up to the first one that is overruled, and after a fall only those of after it. Open and unknown tickets are left out. `not known beyond the newest 100` means that the count stopped after 100 tickets that had to be read one by one. `confirmed: unknown` means that the verdicts cannot be read, such as with `--offline`, or that the model is not known. It never means 0.
- **`overruled since <time>, type: 5 of 12, at most 4`** shows for a part with `keeps` how many of the newest judged decisions since that time were overruled, for each field. It is the time from which [decisions count](#what-is-written-down), or `since` while no bar was met. `countedFrom` in `--json` holds it.
- **`note:`** says for a part on step 1 why it could not be switched on as it stands.

One ticket counts once for each part, also when it was triaged several times: as overruled when any of its decisions since that time is, else by its newest one. A decision made before that time that you overrule later does not count against the part. A ticket that a pull request or a commit solved counts for nothing.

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

- Triage sets a label of a field only while the ticket carries none of the field. So when a later run set a label again, somebody had removed it or two runs went on at once, and it counts as gone for the decisions from before, also while the ticket carries it.
- Triage never overrules itself: when a later run proposes something else and nobody touched the label, the label stays and the verdict stays `open`.
- When you remove or replace a label of triage, the decision that set it is `overruled`. A later decision that proposes what you chose is `confirmed`. When you left the field without a label, a later `none` is judged as a proposed `none`, and a later empty list gets no verdict.
- Such a later decision agrees with you. From then on, a label that is gone counts only against a decision that proposes it again.
- Triage perhaps set a label when its run ended before it recorded what it wrote, or when GitHub gave no clear answer and the label was not there right after. It can still land later. A label that is there then counts as set by triage. `summary` lists a run that did not record its end with `unknown whether triage set it`. A later run sets a label that is not there when it proposes it.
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
- Triage and you often use the same GitHub user. Triage knows its own moves by its records and by the times of GitHub, not by the user. When a run died or GitHub gave no answer, a move can still land in the next 10 minutes. An act in that time by the user of triage that looks like the move is `unknown`, because nobody can tell whose it is. The same act by another login counts as that person's: a closing as proposed is then `confirmed`. It confirms and overrules nothing, and it holds the part until you set a new `since`. So wait 10 minutes before you act on such a ticket.
- The clock of your machine and the clock of GitHub can differ. Triage therefore takes the times of GitHub wherever it has them, and with a clock that is minutes off, those 10 minutes and `since` are off by the same time.

### Labels that the skill set

The skill `triage-ticket` writes with your GitHub user, so its labels look like yours. A machine that agrees with a machine must not earn a step. So the first line of each comment of the skill is a hidden mark that names the labels:

```text
<!-- hancrafted skill triage-ticket {"set":["bug"],"removed":[]} -->
```

A field whose verdict rests on such a label is `unknown`: it confirms nothing and overrules nothing, also when another field of the same part is still open. `why` in `--json` then says `the skill triage-ticket set or removed a label`. A label that you chose beside it still overrules the decision.

- **You remove the comment.** Then nothing tells the label from one of yours, and the decision counts as `confirmed` or `overruled`. Leave the comment, or remove the label with it.
- **Somebody forges a mark.** Anybody who can comment can write one. It can take a confirmation away, and it can never give one. It takes away an overruling only when its author has `admin`, `maintain` or `write` permission, so a stranger cannot hide that you overruled a decision.
- **A mark that cannot be read** takes every confirmation of a field on that ticket away, because nobody knows which labels it meant. A mark is read only at the start of a comment, behind nothing but white space or a byte order mark, and only in the form above, with nothing but white space behind it on its line. White space around a label does not matter. These cannot be read:
  - a mark in another form, or one that names no label, a blank label or a label that no field of the config has
  - a comment without a mark at its start that holds `<!-- hancrafted skill triage-ticket` anywhere, in capitals or not and with any white space or none between the words, such as in a code block or a quote
  - a comment with more than one mark
  - a comment without a mark at its start that holds the words "Triage by the skill `triage-ticket`" anywhere, with or without the backticks
- **You quote the skill in a comment of your own.** When your comment holds one of these two texts, also in the middle of a sentence, it takes the confirmations on that ticket away as well. That is the safe side: a confirmation is lost, and none is made up.
- **You remove a label that the skill could not remove.** The skill writes its comment before it changes the labels. When the mark names a removal, the command for the labels then fails and you remove the label by hand, this overruling counts as `unknown`, because the mark says that it was the skill.
- **An act that the skill did first stays the act of the skill.** The marks of all comments add up. When you later set a label that a mark names as set, or remove one that a mark names as removed, your act stays `unknown`: it neither confirms nor overrules. This also holds for a removal of yours from before the act of the skill. When you remove a proposed label that the skill had set, you overrule the decision.

To overrule triage, remove or replace the label, or reopen the ticket. When you remove a label and leave the field without one, a later run sets the label that it proposes while the ticket still waits and the part still counts as step 2. Without `keeps`, the removal itself makes the part fall back. So replace the label when you want it to stay away. Triage never closes a ticket again that you reopened.
