---
type: decision-record
title: Evals of refine may use an LLM judge
status: accepted
---

# Evals of refine may use an LLM judge

The Refiner approved this on 2026-12-08, in the refine Session for epic #160. It supersedes decision 4 of `docs/decision-records/refine/0005-checks-are-deterministic-bash.md` ("No LLM-as-judge evals yet"). Refine is evaluated headless before its release, and some expectations (does Calibration skip the questions a saved profile answers, does a Phase follow `workflow.yml`) cannot be read by a string match alone. Terms: [Refine glossary](../../../skills/refine/GLOSSARY.md).

## Decisions

1. **LLM-judge graders are allowed** in refine's evals, next to code graders. They live in root `evals/` (`docs/decision-records/0003-evals-one-folder-per-skill-on-plain-promptfoo.md`), never in `skills/refine/`.
2. **Code first.** A check that a deterministic grader can read (a line present or absent, a model name in a trace) uses a code grader; the judge takes only what needs reading for meaning.
3. **Every grader has a known-bad test.** A judge's rubric is tested on a recorded output it must fail, as a code grader is.
4. **Shipped checks stay deterministic.** 0005 decisions 1–3 stand: what ships in `skills/refine/scripts/` is POSIX bash, and the Review rubric stays the only model-graded list a Refiner's run uses. Whether the Review step ships more checks is #165.

## Considered options

- **Code graders only.** Rejected: Calibration and workflow adherence would be graded by brittle string matches.
- **Ship the judge with the skill.** Rejected: it would run on every Refiner's laptop and model budget.

## Consequences

- A judge is itself a model and can drift; its known-bad test is what catches that.
- Grading a run costs a judge call per LLM check.
