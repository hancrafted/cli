---
type: record
workflow: refine-evals
date: 2026-12-09
fortify: skipped
skip-reason: 'Skip: the Operator wants to wrap up before the eval demo on 2026-12-10 and learn the evals hands-on; the six new failure modes stay proposed until a later run repeats them.'
---

# refine-evals

The Workflow that built headless evals of `refine` (spec #160; tickets #162 core, #163 calibration, #164 workflow adherence; Integration PR #175): root `evals/`, promptfoo adapter, code and LLM-judge graders, Phoenix trace links, a before/after on `a639531^1` vs `a639531`. It ran intent first for Thursday's eval meeting. Two reviews (checkpoint on B, final), two fix rounds, a diagnosis, one Operator-chosen scope change; PR #175 CI was still pending at the time of writing.

## Intent

- **Turns:** 1 turn: "Approve as written" (2026-12-08).
- **Moved:** none: the pitch is unchanged from first to last.
- **Outcome:** confirmed 2026-12-08.
- **Drift:** AC-14 ("a, b, d, f, g, h pass on the #150 version") conflicted with what #150 shipped: d and h fail on a639531 because refine 0.4.0 has no rule for them; real, raised to the Operator and resolved by the bet below. Finding 11 (ARCH-003 slow lane vs record 0003 decision 6) was a real conflict with a binding decision; the Operator chose the slow lane. No other drift.
- **Bets:** "Fix refine first" for cases d and h (2026-12-09), new scope after the gate, against Thursday's demo: paid off, one rule in mental-model.md, d and h 3/3 live (a408024).

## spec-push-closes-out-of-scope-tickets

- **Evidence:** PR #175 got Closes #165/#166/#167, tickets out of scope until after Thursday; the Orchestrator edited the body by hand (decisions.md Corrections)
- **Correction:** (Orchestrator's) `drive push --spec 160` wrote "Closes #165/#166/#167" into PR #175 for tickets out of scope until after Thursday; I edited the body by hand. Cause: push takes the closing list from every ticket of the spec, not the in-scope ones.

## decision-branch-reused-after-merge

- **Evidence:** The 0003 amendment was committed on decisions/refine-evals after PR #174 merged; drive push refused; moved to decisions/refine-evals-slow-lane (PR #176)
- **Correction:** (Orchestrator's) I committed the 0003 amendment on `decisions/refine-evals` after its PR #174 had merged; `drive push` refused. Cause: I reused the old Decision worktree; moved to `decisions/refine-evals-slow-lane` (PR #176).

## test-inherits-git-env-corrupts-host-repo

- **Evidence:** Subagent B's tests inherited the commit hook's GIT_DIR and set core.bare=true on the shared repo; fixed by stripping GIT_* in both vitest configs, tests later moved to the slow lane (finding 11)
- **Correction:** (Subagent B's) tests inherited the commit hook's `GIT_DIR` and set `core.bare=true` on the shared repo. Fixed by stripping `GIT_*` in both vitest configs; tests later moved to the slow lane (finding 11).

## subagent-defers-criterion-to-closed-ticket

- **Evidence:** Subagent C's report deferred AC-14 to #150, closed since a639531; the criterion conflicted with what #150 shipped (d and h fail on a639531); escalated to the Operator as a spec conflict
- **Correction:** (Subagent C's) report deferred AC-14 to the closed #150; rejected and escalated as a spec conflict.

## subagent-runs-lint-staged-by-hand

- **Evidence:** Subagent C's manual npx lint-staged left three 'lint-staged automatic backup' entries (stash@{0..2}) on the shared stash; left untouched
- **Correction:** (Subagent C's) manual `npx lint-staged` left three "lint-staged automatic backup" stash entries; later briefs forbid it.

## grader-regex-misses-heading-the-skill-emits

- **Evidence:** Case g failed on /workflow/i against refine 0.4.0's heading C1 'Which kind of work is this?'; found only by a diagnosis on live runs (diag-fg.report.md)
- **Correction:** (Grader's) case g failed on a heading regex that refine 0.4.0 does not match (false negative); found only by a diagnosis on live runs.

## eval-expects-behaviour-the-skill-lacks

- **Evidence:** Cases d and h failed 3/3 on a639531: refine 0.4.0 had no rule for acting for someone else or a product-refined ticket; f was variance of the same kind. Fixed in refine (a408024)
- **Correction:** Bet: Operator chose "Fix refine first" for cases d and h (2026-12-09), new scope after the gate. Paid off: one rule in mental-model.md, d and h 3/3 live (a408024).
