# Closed tickets that triage is scored on

`set.json` holds 40 closed tickets of `hancrafted/skills` and `hancrafted/markdown-harness` with the labels that their history gives, the words of the keyword rule, the bar of each field and the commit of this repository whose copy the agent reads. `corrections.json` holds the labels that were changed, each with its reason. [The seen tickets](../labels-seen/README.md) are an older set of 40 that proves nothing any more, because the config was changed after somebody read its misses. [Score the labels](../../../packages/issue/docs/product/score-the-labels.md) says how to run the score.

Both sets are generated: do not edit them. To change a label, add a correction. A test holds the hash of each set, so after a rebuild write the new hashes into `scripts/label-set-content.test.ts`.

## Run the score in this repository

An installed `hancrafted` can be older than the config, so run the command from the source. Every line below costs what [Score the labels](../../../packages/issue/docs/product/score-the-labels.md) says: a new run is one agent run for each of the 40 cases.

```sh
EVALS_LIVE=1 node packages/cli/src/main.ts issue score labels --model <name>
EVALS_LIVE=1 node packages/cli/src/main.ts issue score labels --continue <result.json>
node packages/cli/src/main.ts issue score labels --rescore <result.json>
EVALS_LIVE=1 REQUESTY_API_KEY="$requesty_key" node packages/cli/src/main.ts issue score labels --jev <result.json>
```

Read [how to pass the key](../../../packages/issue/docs/product/score-the-labels.md#ask-jev) before the last one.

## Build the set again

`scripts/build-label-set.ts` needs a clone of each of the two repositories and one export of the tickets of each. It reads the pinned commit of each clone, so later work does not change the result. A ticket that someone edits or reopens does.

```sh
gh issue list -R hancrafted/skills --state all --limit 1000 --json number,title,body,state,url,closedAt > skills.json
gh issue list -R hancrafted/markdown-harness --state all --limit 1000 --json number,title,body,state,url,closedAt > markdown-harness.json
npm run gen:label-set -- --skills <clone of skills> --skills-issues skills.json --markdown-harness <clone of markdown-harness> --markdown-harness-issues markdown-harness.json --out evals/issue
```

## How a label comes from the history

- **Population.** A closed ticket with commits on the main branch whose `Source:` trailer names exactly this one ticket, with a body of at least 200 characters. Left out: the 60 tickets of the blind labelling and the 15 of the two trials of check writing, because people saw them while the labels and the skill were written. The script lists them.
- **Draw.** Two times 40 of the 99 in the population, each with a fixed seed. The first 40 are the seen tickets. This set comes from the 59 that were left.
- **Type.** A `feat` commit gives `feature`, else a `fix` commit gives `bug`, else `maintenance`.
- **Domain.** Each changed file belongs to a domain of this repository or to none. In `skills`, `skills/` and `evals/skills/` are `skills`, and so is a folder of `evals/` with the name of a skill that the same commit holds. Every other folder of `evals/` is code or data of the harness and is `eval`. Everything else is none, the file `evals/README.md` included. In `markdown-harness` everything is `markdown` except files in the root, dot folders and `scripts/`. The main domain is the one with the most changed lines. When it has at least 20% of all changed lines, it must be named and every domain with at least 20% may be named. Otherwise the answer is `none`. Binary and lock files count no lines.
- **What the agent sees.** Title and body as they are, the label `needs-triage`, the author `maintainer`, no comments, and the number of the case instead of the number of the ticket. The command never says which repository a ticket comes from.

The folders below `evals/` in the history of `skills` up to the pinned commit are:

| Folder | Domain | When it existed |
| --- | --- | --- |
| `evals/skills/` | `skills` | since 2026-12-10 |
| `evals/refine/` | `skills`, because `skills/refine/` was there in each of its commits | 2026-12-09 to 2026-12-10 |
| `evals/harness/` | `eval` | since 2026-12-10 |
| `evals/agents/`, `evals/core/`, `evals/fixtures/`, `evals/runners/` | `eval` | 2026-12-09 to 2026-12-10 |
| `evals/tracing/` | `eval` | 2026-12-08 to 2026-12-10 |

## Limits of the key

- The text of a ticket can name its repository or its ticket number.
- The history says what was done, not what the ticket should have asked for. That is what a correction is for.
- The population has no ticket for the domains `init`, `adr`, `verify`, `slots` and `issue`, so the score proves nothing about them.

## When a set is used up

A change of the config or of the skill that rests on the misses of a set makes that set seen: its next score is higher than the score on tickets that nobody read. Measure such a change on tickets that were not used. 19 are left in the population, so the next set needs newly closed tickets.

## What this set showed

On 2026-12-30 GitHub Copilot with `claude-sonnet-5.5` reached 30 of 40 for the type and 33 of 40 for the domain, so it met neither bar. Two answers were refused because the skill showed an empty list where a domain needs `none`. The skill was corrected after that run, and nothing was changed because of what a ticket of this set says.

The type of a ticket comes from the prefix of its commits, which is a weak key: the two blind readers, who saw the change itself, agree with it in 33 and 34 of 40, and with each other in 38. The domain is a sound key: they agree with it in 40 and 39.

## Labels that were read blind

Before the first run on this set, two agents labelled all 40 tickets by the config alone. They saw the ticket and its commits, and neither the labels of the history nor the answers of the other. Where both were sure and gave the same label, and the history gave another one, `corrections.json` holds their label.

## A correction

```json
[
  {
    "case": "case-07",
    "field": "domain",
    "expected": { "must": ["skills"], "may": ["skills", "eval"] },
    "reason": "The ticket asks for the eval cases of a skill, but its commits changed mostly the harness.",
    "by": "maintainer"
  }
]
```

A correction without a reason, or for a case, field or value that does not exist, is refused. `--rescore` applies the corrections of today to a stored result.
