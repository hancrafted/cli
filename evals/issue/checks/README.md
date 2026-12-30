# Closed tickets that the checks of triage are replayed on

`set.json` holds 36 closed tickets of `hancrafted/skills` and `hancrafted/markdown-harness`, each with the commit of its real change and the parent of that commit. 5 of them are bugs. It also holds the two bars and, for each repository, the commands that prepare a copy of a commit. `already-solved.json` holds the cases that the Maintainer confirmed as already solved on the old code. [Score the checks](../../../packages/issue/docs/product/score-the-checks.md) says how to run the replay.

## How the cases were found

Read on 2026-12-29 against GitHub and the history of both repositories:

1. 49 closed tickets have exactly one commit that names them in `Source:`, with tests of their own and at most 800 changed lines.
2. The tests of that commit ran on the commit and again on its parent with the new test files.
3. In 36 of them a test fails because of behaviour on the parent and every test passes on the commit. These are the cases. Of the others, 10 fail only because a new file is missing, 1 does not notice the change and 2 have no tests to run.

The bugs are the tickets 40, 175, 176, 188 and 193 of `hancrafted/markdown-harness`. Some tickets have a `fix` commit and are no bug, such as one that asks for a new skill.

## What the score cannot show

15 of the 36 cases were used while the prompt for checks was developed: 10 drawn at random, 5 from each repository, and then all 5 bugs. The wording that the agent gets was written from what these runs showed. So the score on them is not a score on unseen tickets, and the bar for bugs is measured on seen tickets only. Read it as the best that the check can be expected to do. A result on tickets that nobody saw needs new closed bugs, and there are none in these two repositories today.

## Build the set again

`tickets.json` names each ticket with its two commits, the bugs, the bars and the prepare commands. `set.json` is generated from it and from the title and body that each ticket has on GitHub today: do not edit it. A ticket that someone edits gives another set, and `--continue` and `--rescore` then refuse an older result.

```sh
npm run gen:check-set
```

`gh` has to be signed in. The command only reads.

## Confirm a case as already solved

```json
[{ "case": "case-24", "reason": "The old code already held what the ticket asks for.", "by": "maintainer" }]
```

An entry without a reason or a name, or for a case that the set does not have, is refused. `--rescore` applies the entries of today to a stored result.
