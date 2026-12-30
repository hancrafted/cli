# Seen tickets of the label score

`set.json` holds the first 40 closed tickets that triage was scored on. [Tickets that triage is scored on](../labels/README.md) says how both sets are made. `corrections.json` holds four labels that the Maintainer changed after a blind reading of all 40.

Do not judge triage by this set. On 2026-12-30 GitHub Copilot with `claude-sonnet-5.5` reached 36 of 40 for the type and 33 of 40 for the domain, and 38 and 34 after the corrections. Then the config was changed because of the misses, so these tickets are no longer unseen.

Use it to look for a step back after a change, at one agent run for each case:

```sh
EVALS_LIVE=1 node packages/cli/src/main.ts issue score labels --set evals/issue/labels-seen --model <name>
```
