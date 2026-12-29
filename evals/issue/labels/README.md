# Closed tickets that triage is scored on

`set.json` holds 40 closed tickets of `hancrafted/skills` and `hancrafted/markdown-harness` with the labels that their history gives, the words of the keyword rule, the bar of each field and the commit of this repository whose copy the agent reads. `corrections.json` holds the labels that a person changed. [Score the labels](../../../packages/issue/docs/product/score-the-labels.md) says how to run the score.

The set is generated: do not edit it. To change a label, add a correction.

## Build the set again

`scripts/build-label-set.ts` needs a clone of each of the two repositories and one export of the tickets of each. It reads the pinned commit of each clone, so later work does not change the result. A ticket that someone edits or reopens does.

```sh
gh issue list -R hancrafted/skills --state all --limit 1000 --json number,title,body,state,url,closedAt > skills.json
gh issue list -R hancrafted/markdown-harness --state all --limit 1000 --json number,title,body,state,url,closedAt > markdown-harness.json
npm run gen:label-set -- --skills <clone of skills> --skills-issues skills.json --markdown-harness <clone of markdown-harness> --markdown-harness-issues markdown-harness.json --out evals/issue/labels
```

## How a label comes from the history

- **Population.** A closed ticket with commits on the main branch whose `Source:` trailer names exactly this one ticket, with a body of at least 200 characters. Left out: the 60 tickets of the blind labelling and the 15 of the two trials of check writing, because people saw them while the labels and the skill were written. The script lists them.
- **Draw.** 40 of the population, with a fixed seed.
- **Type.** A `feat` commit gives `feature`, else a `fix` commit gives `bug`, else `maintenance`.
- **Domain.** Each changed file belongs to a domain of this repository or to none. In `skills`, `skills/` and `evals/skills/` are `skills`, and `evals/harness/`, `graders/`, `scripts/` and `tracing/` below `evals/` are `eval`. In `markdown-harness` everything is `markdown` except files in the root, dot folders and `scripts/`. The main domain is the one with the most changed lines. When it has at least 20% of all changed lines, it must be named and every domain with at least 20% may be named. Otherwise the answer is `none`. Binary and lock files count no lines.
- **What the agent sees.** Title and body as they are, the label `needs-triage`, the author `maintainer`, no comments, and the number of the case instead of the number of the ticket. The command never says which repository a ticket comes from.

## Limits of the key

- The text of a ticket can name its repository or its ticket number.
- The history says what was done, not what the ticket should have asked for. That is what a correction is for.
- Older folders of `skills`, such as `evals/refine/`, count for no domain.
- The population has no ticket for the domains `init`, `adr`, `verify`, `slots` and `issue`, so the score proves nothing about them.

## A correction

```json
[
  {
    "case": "case-07",
    "field": "domain",
    "expected": { "must": ["skills"], "may": ["skills", "eval"] },
    "reason": "The ticket asks for the eval cases of a skill, which the old folder layout hides.",
    "by": "maintainer"
  }
]
```

A correction without a reason, or for a case, field or value that does not exist, is refused. `--rescore` applies the corrections of today to a stored result.
