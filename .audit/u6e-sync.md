# U6e-sync: refine and its suite from skills 038909e to 1612da4

Lever: `SYNC_TRAILER=... sh scripts/eval-strip/sync-skills.sh ~/Developer/skills 038909e 1612da4` (merge 4d1c4f18, second parent = rewritten 1612da4).

- 17 skills commits rewritten; per-commit proof matched author, dates, message, parents and tree under packages/eval.
- Conflicts 2: `evals/README.md` and `evals/skills/fake-cli/promptfooconfig.yaml`. Both kept HEAD (hancrafted:provider ids, no fixed tracing port) and took upstream's `tests: file://cases/*/*.json` and the cases/<suite>/ layout text.
- Conformed in the merge: strip-comments and invert-blocks run on 38 touched .ts paths (10 stripped). The invert script appends three empty describes to a non-test file with no describe; removed by hand from 13 grade.ts and lib files (the gate caught it in verify:commit). Fixed after review: `.audit/u5f-invert-blocks.py` now prints NOOP and writes nothing for a file that is not `*.test.*` or holds no top-level describe.
- Strip policy: 0 removed; 3 kept case files dropped (moved into suite folders upstream); manifest `scripts/eval-strip/kept-files.txt` updated by the script.
- skills/refine: SKILL.md, CHANGELOG.md, references/review-rubric.md, references/spec.md, scripts/home.test.ts arrived by the merge; docs/ and decision-record changes upstream are outside the kept set.

Suite now: 26 cases (calibration 9, workflow 6, intent 2, explore 2, spec 7; was 15), 26 proof pairs (11 new), 17 fixtures (was 7), 3 new LLM-judge rubrics with live tests (skipped offline).

Checks at 4d1c4f18:
- `npm run gate` PASS (eval-strip, check-skills, test 86.5 s, fake-cli-baseline).
- `hancrafted markdown check --each packages/eval/skills` exit 0, no config change needed.
- `npx vitest run --config vitest.slow.config.ts`: 17 files, 107 tests PASS.
- `node packages/cli/src/main.ts verify build` PASS (adopter-eval 52.4 s).
- `U5D_RUNS=2 sh scripts/fake-cli-baseline/fake-cli-baseline.sh cli dist/hancrafted` SAME, twice.
- `npx vitest run packages/eval/evals/skills`: 37 files, 338 tests PASS.

Planted reds, by hand (plant.sh not used; the plant fix of U6c-5 had not landed), each followed by `git checkout` of the suite:
- fixture claim: delete `fixtures/explore-close-shown/.scratch/refine/2026-12-10-sentence-count/explore.md`; `fixtures.test.ts` RED: `explore-close-shown: phase.sh reads its Session at Phase explore`, expected 'intent' to be 'explore'. A first plant (delete intent.md) stayed GREEN: no claim covers that file.
- proof round: copy `cases/explore/proof/EXP01.good.json` over `EXP01.bad.json`; `layout.test.ts` RED: `runs every code grader of a case on its known-good round ... and its known-bad round (one fails)`, expected [ Array(1) ] to deeply equal [].

No live or paid runs. The U5e live reference (038909e) no longer matches the suite; the U6e live run sets the new one.

## Review closure (F1 to F4)

Commits after 1893257b: judge shim for the live tests, cases/<suite>/<suite>.json in init and the adopter check, invert-blocks guard with the count fixes, results-reader and zone edge.

- F1: `rubric.live.test.ts` x4 now share `evals/harness/testing/rubric-judge.ts`, which stages `assets/judge.mjs` + `exchange.mjs` with a `run.json` naming this checkout's `packages/cli/src/main.ts`, the shim `hancrafted eval` writes (run.ts writeShims). The same files also pointed at `packages/eval/node_modules/.bin/promptfoo`, which does not exist; the helper uses the root binary. Offline proof: `packages/eval/evals/harness/live-lane.test.ts` (5 tests: shim loads and names `agent:claude-judge`, promptfoo binary exists, every `harness/...` path a live test names resolves, `vitest.live.config.ts` with EVALS_LIVE unset exits 1 with the opt-in message and runs no test). It failed 2 of 5 on the old live tests (path check and the lane check, before the lane regex was tightened), passes now. The helper reads rows with `readRun`; `promptfoo-fields.test.ts` and fallow boundaries caught the first draft; `eval:skills:refine` now allows `eval:test` in `harness.config.json` (a zone edge, not an exemption).
- F2: eval-template and `scripts/adopter-eval-suite.ts` write `cases/<suite>/<suite>.json` with `tests: file://cases/*/*.json`; `scripts/parity-init.allowlist.json` path follows. New eval.test.ts case. refine-dogfood has no example suite, so `update --check` there reports only creates; the flat-example hand move is an entry in `packages/init/docs/setup-knowledge.md`.
- F3: recorded on the U6j line of the todo file.
- F4: counts corrected above (7 fixtures before, 26 proof pairs of which 11 new, 38 .ts paths). F-invert: guard added, proof on `graders/code/asks-about-each-topic/grade.ts`: old script `--write` added 9 lines, new script prints NOOP (not a test file; a `.test.ts` copy prints NOOP: no top-level describe).

Planted reds by hand, each restored by `git checkout`:
- judge path broken again: append `const judgeProvider = 'evals/harness/promptfoo/judge-provider.ts';` to a live test; `npx vitest run --project eval packages/eval/evals/harness/live-lane.test.ts` RED: `resolves every harness path a live test names`.
- init example flat again: `sed 's#cases/example/example.json#cases/example.json#'` on eval-template.pure.ts; `npx vitest run --project init packages/init/src/integrations/eval.test.ts` RED: 2 tests (scaffold list, example case location).
- adopter check flat again: `sed 's#cases/echo/echo.json#cases/echo.json#'` on scripts/adopter-eval-suite.ts; `node packages/cli/src/main.ts verify build` RED in adopter-eval: `rows undefined=true ... expected ECHO01=...`, `report.md has no passing row`.

Final checks at the tip: `npm run gate` PASS; `npx vitest run --config vitest.slow.config.ts` 17 files, 107 tests PASS; `node packages/cli/src/main.ts verify build` PASS (adopter-eval 47.0 s); `U5D_RUNS=2 sh scripts/fake-cli-baseline/fake-cli-baseline.sh cli dist/hancrafted` SAME, twice. No live or paid run.
