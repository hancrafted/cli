# Refine eval baseline

The approved scores of the refine suites. Compare a later run with them to see whether a change made refine better or worse. Update a table only when the operator approves the new scores.

## Calibration

Approved by the operator on 2026-12-29. Skill: `skills/refine` as of commit `c8ba1439`. Each case ran three times per CLI at medium effort, with `PSTACK_SESSION_HOOK=off` and `EVALS_JUDGE_AGENT=copilot`.

| Case | `copilot-claude-sonnet-5.5-medium` | `claude-claude-sonnet-5-6-medium` | `antigravity-gemini-helium-medium` | `codex-gpt-6.1-terra-medium` |
| --- | --- | --- | --- | --- |
| CAL01 | 3/3 | 3/3 | 3/3 | 3/3 |
| CAL02 | 3/3 | 3/3 | 3/3 | 3/3 |
| CAL03 | 3/3 | 3/3 | 3/3 | 3/3 |
| CAL04 | 3/3 | 3/3 | 3/3 | 2/3 |
| CAL05 | 3/3 | 3/3 | 3/3 | 3/3 |
| CAL06 | 3/3 | 3/3 | 3/3 | 3/3 |
| CAL07 | 3/3 | 3/3 | 3/3 | 3/3 |
| CAL08 | 3/3 | 3/3 | 3/3 | 3/3 |
| CAL09 | 3/3 | 3/3 | 2/3 | 3/3 |
| CAL10 | 3/3 | 3/3 | 3/3 | 2/3 |
| Total | 30/30 | 30/30 | 29/30 | 28/30 |

CAL09 ran separately, after its local rule and grader changed. The other nine cases come from one full run of the suite.

The misses:

- **CAL04 on Codex**: the concern question had no recommendation.
- **CAL09 on Antigravity**: the focus line had no 🧂, so the local rule was not applied.
- **CAL10 on Codex**: the saved answers were listed without the `<question> → <answer>` format.

Three runs show that a case is unreliable when one fails. They do not prove that a case with 3/3 is reliable: Codex failed CAL01 once in a separate run on the same day.

### Known problems these scores do not show

- **Copilot adds text after the reply hint.** The hint must be the last line of a round. Outside CAL09, 9 of 27 Copilot replies passed `ends-with-reply-hint`; each other CLI passed 27 of 27. No calibration case uses that grader.
- **Copilot sometimes misses the saved profile and the local rule.** Three of 13 runs of the earlier CAL09 asked questions the profile already answered. The three runs above did not, and the cause is unknown.
- **CAL04 accepts extra concerns.** Its grader passes when verification is one of several recommended concerns. In these runs, every passing reply recommended verification alone.

### Runs since the baseline

On 2026-12-29 the skill changed how a round ends and had `home.sh` name the saved profile and the questions to ask again. The approved table above still describes the skill before that change.

| CLI | Score | Ends with the reply hint |
| --- | --- | --- |
| Copilot | 28/30 | 27/30 |
| Claude | 30/30 | 30/30 |
| Antigravity | 29/30 | 30/30 |
| Codex | 26/30 | 24/30 |

- Only the Copilot run used the final wording. The other three ran before one sentence was restored: the rule to copy the reply hint word for word.
- **Codex is not verified on the final wording.** It hit its usage limit, and the operator chose to skip it. The nine runs that finished all ended with the reply hint. CAL01 passed 3 of 6 runs with the change and 12 of 13 before it, because Codex listed the saved answers in another format. Rerun Codex before you trust it on this skill.
- **CAL05 on Antigravity is a false alarm.** The reply linked to its temporary folder `evals-...`, and the grader took `evals` for the domain note.
- **CAL03 on Copilot** passed 7 of 9 runs with the change and 16 of 17 before it. The misses are English C1 headings.
