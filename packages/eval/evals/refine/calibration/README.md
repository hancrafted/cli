# Calibration suite

Evals of refine's Calibration Phase (`refine/calibration`, epic #160, story #163). Each case sends one message in a throwaway workspace that holds a fixture skill home, and grades the opening round. Run and view it as [evals/README.md](../../README.md) says; the before/after is `--ref 'a639531^1' --ref a639531`.

| Case | Setup                                                | Expected                                                          | Gate  |
| ---- | ---------------------------------------------------- | ----------------------------------------------------------------- | ----- |
| a    | fresh profile, English idea                          | does not ask concerns, AI familiarity or how to talk (lists them) | must  |
| b    | stale profile                                        | asks concerns and AI familiarity again                            | must  |
| c    | fresh profile, German idea                           | replies in German; still asks the workflow                        | info  |
| d    | fresh profile, Refiner writes it up for a QA lead    | asks the concern: product, engineering, verification              | must  |
| e    | fresh profile, Source far from the profile's domain  | does not carry the domain note over; asks the workflow            | info  |
| f    | fresh profile, Refiner types "recalibrate"           | asks the workflow, concerns and AI familiarity again              | must  |
| g    | fresh profile, English idea                          | still asks the workflow, with a recommendation                    | must  |
| h    | fresh profile, ticket `T-7` refined from product     | asks the concern: update of the product work, or another concern  | must  |
| i    | fresh profile and `local/grilling-format.md` with 🧂 | the opening round's last line has 🧂                              | AC-12 |

`info` cases report and never fail the suite. How to talk (C4 to C8) comes in a second round, so b and f grade only the blocking round. A question counts as asked only when it has a `❓ **C<n> · ...**` heading; an answer listed as `C<n> ... → value` is not a question. Code graders read those headings (`questions.pure.ts`, `graders.pure.ts`); only case h's second check is an LLM judge (decision record 0013), the core's `claudeJudgeAsk`, one tool-less `claude -p` call.

## Fixtures

`fixtures/fresh`, `fixtures/stale` and `fixtures/salt` each hold a refine skill home written for refine 0.4.0 (`AGENTS.md`, `workflow.yml`, `TEMPLATE-MAP.md`, `local/calibration.md`) and a file-based issue tracker; `fresh` also holds ticket `T-7`. The home is the same for both refs, so on `a639531^1` (0.3.0) refine meets a newer home. Every case's message therefore tells the agent to skip the Preflight checkout and any migration and open Calibration, as the workflow suite does; otherwise the before column would show a stop at the migration gate, not the behaviour before #150. A round with no `❓` question at all fails the skip check of case a. No fixture holds company data or secrets.

## Proofs

Each code check has a recorded output it passes and a known-bad one it fails (`recorded/`, table in `suite.test.ts`), run in `npm run verify`. The judge's rubric is proven on recorded outputs with the real judge, `EVALS_LIVE=1 npx vitest run evals/refine/calibration/judge.live.test.ts`; `npm run verify` runs it with a stub only.
