---
title: What an agent run reports
description: The duration, tokens and cost that `agentHarness.run` answers for each agent CLI, which field of the CLI each number comes from and when it is absent. Read it before you compare runs by these numbers or change how a run is read.
type: product
---

# What an agent run reports

`agentHarness.run` answers each run with `milliseconds` and, where the CLI tells it, `usage`. `hancrafted eval` puts both into the metadata of each row, fills the `tokenUsage` and `cost` fields of promptfoo, and ends `report.md` with one line of sums per provider.

`milliseconds` is the time of the CLI process. The harness measures it, so every agent has it. The time to prepare a copy of the repository is not in it.

A run of Claude Code or Copilot also answers with `modelAnswered`. It is `false` when the stream holds no output of the model. Output is a text, a thought or a tool request:

- **Claude Code:** an `assistant` event with a block that is not an empty text. Claude Code also words its own errors as an `assistant` event, with the model `<synthetic>`. Those do not count.
- **Copilot:** an `assistant.` event with a text in `content`, `deltaContent` or `inputDelta`, or with an entry in `toolRequests`. Events such as `assistant.turn_start`, `assistant.turn_retry` and `assistant.service_tier_wait` come before any output and do not count. The names are from the event schema of Copilot 1.0.129.

Then the CLI hung or ended before the model said anything, which can also happen with code 0. Codex and Antigravity have no such field. An answer with `failure` means that [the agent reported an error itself](run-an-agent-isolated.md).

## What the numbers mean

| Field | Meaning |
| --- | --- |
| `inputTokens` | all tokens that the models read, the cached ones included |
| `cachedInputTokens` | the part of `inputTokens` that came from a cache |
| `outputTokens` | all tokens that the models wrote, thinking included |
| `costDollars` | the cost in US dollars that the CLI reports itself |
| `premiumRequests` | the premium requests that Copilot counts against a subscription |

A number that the CLI does not report is absent, never 0. `hancrafted` computes no cost from a price list. A run with several models or subagents counts all of them, or reports no tokens.

A judge call (`agentHarness.ask`) answers with `milliseconds` and no `usage`, because it reads the reply as plain text.

## Where each number comes from

| Field | Claude Code | Copilot | Codex | Antigravity |
| --- | --- | --- | --- | --- |
| `inputTokens` | `inputTokens` + `cacheReadInputTokens` + `cacheCreationInputTokens` | `usage.inputTokens` | `input_tokens` | `input_tokens` + `cache_read_tokens` |
| `cachedInputTokens` | `cacheReadInputTokens` | `usage.cacheReadTokens` | `cached_input_tokens` | `cache_read_tokens` |
| `outputTokens` | `outputTokens` | `usage.outputTokens` | `output_tokens` | `output_tokens` |
| `costDollars` | `total_cost_usd` | not reported | not reported | not reported |
| `premiumRequests` | not reported | `totalPremiumRequestCost` | not reported | not reported |

### Claude Code

The last `result` event of the stream holds `total_cost_usd` and one entry per model in `modelUsage`. The harness sums the entries. It does not read `result.usage`, which counts only the main agent. The descriptions that Claude Code 2.1.332 carries for its stream say that `modelUsage` covers subagents and internal calls too, and that `total_cost_usd` is an estimate. So a run on a subscription also has a cost, which you do not pay per run. A result with an empty `modelUsage`, such as after a crash, gives no usage.

### Copilot

The stream of `--output-format json` holds no token counts. Copilot gets `--usage-output-file` with a file outside the folder of the run, or in the temporary folder of an isolated copy, and writes its usage there when it ends. The harness sums `modelMetrics`, which holds one entry per model. That these entries include the subagents is inferred: they are the totals of the session, beside a breakdown per agent in `agentMetrics`. `premiumRequests` falls back to `usage.premiumRequests` of the `result` event. A run that is stopped at its timeout writes no file.

The option needs Copilot 1.0.80 or later, and an older Copilot refuses to start with it. The names come from the schemas and the changelog of Copilot 1.0.129.

### Codex

The `turn.completed` event holds `usage`. The [example in the documentation of Codex](https://learn.chatgpt.com/docs/non-interactive-mode) shows the fields, and in the source of Codex `input_tokens` includes `cached_input_tokens`. It is not known whether the turn counts subagents, so a run with a `collab_tool_call` item reports no usage.

### Antigravity

The `result` event holds `usage`, as [the documentation of its headless mode](https://antigravity.google/docs/cli/headless) shows. In its example of a second turn, `cache_read_tokens` is larger than `input_tokens`, so the harness adds the two. That `output_tokens` includes `thinking_tokens` is inferred from `total_tokens`, which equals input plus output in each example. It is not known whether the result counts subagents, so a run with steps of a second conversation reports no usage.

## What is not proven

These names were read from files and documents. No run of a real CLI confirmed them for this document. Stand-in streams test each mapping.
