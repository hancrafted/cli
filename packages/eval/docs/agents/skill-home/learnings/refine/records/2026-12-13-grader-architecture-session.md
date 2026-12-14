---
type: record
workflow: grader-architecture-session
date: 2026-12-13
fortify: pending
---

# grader-architecture-session

## explore-scope-not-amended-into-intent

- **Evidence:** Q19 (one round reader) and Q14 (ADRs extend to evals/) were decided in Explore but traced to no intent line until the Review flagged it (R1); .scratch/refine/2026-12-13-grader-architecture/review.md

## spec-facts-untagged-or-missourced

- **Evidence:** Review found 9 untagged or mis-sourced facts (R6) and web sources cited beyond what they support (R7); facts had been taken from subagent reports straight into spec.md; .scratch/refine/2026-12-13-grader-architecture/review.md

## main-thread-reads-codebase

- **Evidence:** In Explore and Spec the main thread grepped evals/ for skipped, read .archgate/adrs front matter and counted eval files directly, against SKILL.md §9 (Subagents and model tiers)

## worktree-misses-local-profile

- **Evidence:** home.sh printed State: user-setup in worktree refine-eval-hardening-2a707b because docs/agents/skill-home/refine/local/ is gitignored; the agent copied local/calibration.md from the main checkout by hand
