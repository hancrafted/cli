# Grader kit

`hancrafted init` and `hancrafted update` own the files in this folder and replace them. Import `Grader`, `verdict` and `notGraded` from `graders/` in your graders; put helpers of your own next to the suite, in `evals/skills/<skill>/graders/lib/`.

- `graders/grader.types.ts`: `Grader`, the type of a grader.
- `graders/verdict.pure.ts`: `verdict(pass, reason)` and `notGraded(reason)`, the only way to build a verdict.
- `metadata.pure.ts`, `tool-call.types.ts`: `GraderContext`, what a grader reads from `context.metadata`.
- `guards.pure.ts`: `isRecord`.
- `graders/code/ends-with-line-containing/grade.ts`: a grader the refine suite shares.
- `human-rating.md`: how to rate a human grader in promptfoo's viewer.

promptfoo is pinned to ~0.128.0. npm warns that its esbuild and fsevents install scripts are not covered by allowScripts.
