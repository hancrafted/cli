---
type: decision-record
title: Subagents run on explicit model tiers
status: accepted
---

# Subagents run on explicit model tiers

The Maintainer approved this on 2026-12-08, in the refine Session for epic #141. refine named no model and no orchestration rule, so rib wrote one in prose, and Claude Code's built-in Explore subagent defaults to Opus on direct connections (code.claude.com/docs/en/sub-agents). Terms: [Refine glossary](../../../skills/refine/GLOSSARY.md).

## Decisions

1. **Facts from subagents.** Codebase facts come only from exploration subagents. The main thread reads the Session folder, the home, the contract files and the reports, and posts one "Looking up…" line while they run.
2. **Tiers per task.** Exploration `light`, web research `mid`, the Review `top`; the names reuse drive's `mid` and `top` and add `light`.
3. **Mapped in the Workflow file.** `models:` maps tiers to models, default haiku, sonnet, opus.
4. **Explicit on every dispatch.** Each dispatch names its tier's model, as drive does (`skills/drive/references/dispatch.md`); a subagent never inherits the main thread's model.

## Considered options

- **Inherit the parent model.** Rejected: exploration then runs on the most expensive model.
- **Name models in refine itself.** Rejected: model names change faster than refine; a project maps them.

## Consequences

- An Opus lead with Sonnet workers beat a single Opus by 90.2% on Anthropic's research eval (anthropic.com/engineering/multi-agent-research-system); `top` for review is an assumption (a panel of smaller judges beat one large judge, arXiv 2404.18796).
- A Session transcript shows a model on every dispatch, which the dogfood Session checks.
