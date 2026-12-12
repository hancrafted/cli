---
type: record
workflow: evals-restructure
date: 2026-12-10
fortify: skipped
skip-reason: 'Skip Fortify'
---

# evals-restructure

The Workflow that restructured `evals/` into one folder per skill on plain promptfoo (Epic #179; Stories #180 to #188; Integration PR #191). It ran intent first for the 2026-12-10 demo and the 2026-12-11 release. Two Decision PRs (#190, then #192 amending 0004 for `--regrade`), a spike, two reviews (the #181 checkpoint and the final), two fix rounds and one Operator escalation ("Accept both": the AC-6 `sleep 2` hook fenced as tech debt, #193, and `--regrade` keeping its own replay). No monitor ran. CI on PR #191 at the time of writing: unit tests passed, static checks still running on the last push; the earlier pushes were green.

## Intent

- **Turns:** 1 turn: "Approved" (2026-12-09), on the intent statement and pre-flight list read back from the refine Session.
- **Moved:** none: the statement is unchanged from first to last.
- **Outcome:** confirmed 2026-12-09.
- **Drift:** found by the final review, all real. P1: the pass@3 / pass^3 report was missing (fixed). P5: a repeatable `--ref` was asked for, which the tradeoff order (readability and less own code over breadth) rejects; resolved by decision: one ref per run, a second `--ref` errors. P2: the per-grader proof was weaker than the legacy known-bads (fixed, one judge known-bad not restored). The #181 checkpoint review's minor drift (P1, P2, P4) was fixed in its fix task.

## subagent-leaves-live-flag-exported

- **Evidence:** Subagent of #180 kept EVALS_LIVE=1 exported, so the pre-commit gate ran a real Copilot smoke test (decisions.md, 2026-12-09); later briefs say to unset it
- **Correction:** (Subagent, #180) kept `EVALS_LIVE=1` exported, so the pre-commit gate ran a real Copilot test. Cause: the brief did not forbid it. Fix: brief rule 4.

## dispatch-check-run-over-all-tickets-at-once

- **Evidence:** drive dispatch check over all Stories reported overlaps between later waves (decisions.md Corrections); checked per wave afterwards
- **Correction:** (Orchestrator, mine) checked all tickets at once with `drive dispatch check`, which reported overlaps between later waves. Cause: misuse; fix: check per wave.

## ticket-files-miss-path-an-earlier-story-moves

- **Evidence:** #185 and #186 both needed evals/harness/promptfoo/cli.ts, moved by #181 after the tickets were filed; #186 waited for #185 (decisions.md)
- **Correction:** (Orchestrator, mine) wrote the Stories' Files lines without `evals/harness/promptfoo/cli.ts`, so #185 and #186 overlapped and had to run in sequence. Cause: the run entry moved in #181 after the tickets were filed.

## background-watch-started-by-shell-ampersand

- **Evidence:** drive pr watch 192 started with & inside a foreground call; pkill -n then killed the real background watcher; restarted (decisions.md Corrections)
- **Correction:** (Orchestrator, mine) started `drive pr watch 192` with a shell `&` inside a foreground call, then `pkill -n` killed the real background watcher. Cause: not using the harness's background run; restarted.

## parallel-live-runs-collide-on-fixed-port

- **Evidence:** EADDRINUSE on 4318 in #188's slow lane twice while the AC-6 task ran live runs; confirmed from both sides; follow-up issue #195
- **Correction:** (Orchestrator, mine) ran parallel tasks whose slow lanes and live runs both bind the fixed OTLP port 4318: EADDRINUSE in #188 and the AC-6 task. Cause: shared fixed port; follow-up https://github.com/hancrafted/skills/issues/195.

## labeled-output-carries-no-metadata-for-graders

- **Evidence:** Surfaced in #181's review fix and again in #184 (dispatch checks in their own cases with empty metadata.proof); caught by review, not by a check; follow-up issue #194
- **Correction:** (Subagent, #181 and #184) labeled outputs carry text only, so graders reading metadata had no proof; surfaced twice before the final review. Follow-up https://github.com/hancrafted/skills/issues/194.

## slow-test-fails-under-parallel-subagent-load

- **Evidence:** skills/to-review page-skeleton.slow.test.ts failed on dark-theme contrast (1.06:1 on 'Fit') at the #181-fix push and again in #186's worktree; untouched by this branch, passes alone
- **Correction:** (Pre-push) skills/to-review page-skeleton.slow.test.ts contrast flake under load, twice (#181-fix push, #186 worktree); passes alone. Not caused by this branch.

## rewrite-deletes-feature-no-story-owns

- **Evidence:** The pass@3 / pass^3 report (0004 decision 3, Intent constraint) went with the legacy code in #188; only the final review found it (P1, high); fixed in dc99e0d
- **Correction:** (Orchestrator, mine) the pass@3 / pass^3 report was deleted with the legacy code in #188 and no Story owned its replacement; caught only by the final review (P1). Cause: #181's Delivers line did not name the report although 0004 decision 3 lists it.

## migrated-proof-drops-per-grader-known-bads

- **Evidence:** Final review P2: per-case proof lost workflow-without-recommendation.md, carries-domain-note-over.md and the judge's asks-everything.md; fixed with per-grader fails entries; judge's asks-everything.md not restored (needs a live judge call)

## required-label-missing-from-tracker

- **Evidence:** The tech-debt label did not exist when #193 was filed for the AC-6 fence; created by the Orchestrator
- **Correction:** (Orchestrator, mine) the `tech-debt` label did not exist; created it for #193 (GEN-004 requires it).
