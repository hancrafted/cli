---
type: decision-record
title: Agent context lives under docs/agents/, governed by one path rule
status: accepted
---

# Agent context lives under docs/agents/, governed by one path rule

The Maintainer approved this on 2026-12-08, in the refine Session for the epic "refine owns its general behaviour; agent homes move under docs/agents/". Skill homes sat at `docs/<skill>/`, next to product docs: in rib, `docs/refine/` sits beside module folders such as `timekeeping/`. No single path rule could say who may change the files that steer every later agent.

## Decisions

1. **One subtree.** Every skill home lives at `docs/agents/skill-home/<skill>/`, and `docs/agents/` stays the domain home. Nothing else a skill reads as context lives elsewhere in `docs/`.
2. **Path-based governance.** Because agent context is one subtree, one CODEOWNERS entry or CI path filter over `docs/agents/` can restrict who changes it and trigger extra review, without listing each skill.
3. **`AGENTS.md` is the contract.** Each home's contract file is `AGENTS.md`, not `README.md`. The context protocol still reads it explicitly; harness auto-loading is a bonus: Claude Code loads a nested `AGENTS.md` on Read when the folder has no `CLAUDE.md`, Codex does not load below the cwd, and Gemini loads it only through `context.fileName`.
4. **Human-facing records stay.** Decision records (`docs/decision-records/`) and glossaries stay where human readers find them; they are not moved under `docs/agents/`.
5. **Enforced.** SKL-003's `skill-context-section` rule rejects a `## Context` home outside the skill's own `docs/agents/skill-home/<skill>/` or `docs/agents/`.

## Considered options

- **`docs/agents/skills/<skill>/`.** Rejected: reads as if the skills themselves live there.
- **`docs/agents/skill-context/<skill>/`.** Considered; `skill-home` matches the existing term "skill home".
- **Keep `docs/<skill>/`, govern by listing each folder.** Rejected: every new stateful skill needs a new governance entry, and homes stay mixed with product docs.
- **Move decision records and glossaries too.** Rejected: they serve human readers first.

## Consequences

- Moving the homes is a breaking change for every stateful skill: each migrates its home on the Maintainer's yes and never overwrites the Maintainer's values. The protocol block is byte-identical across skills, so the ADR changes first and the skills follow.
- Writing the CODEOWNERS file itself is a follow-up.
