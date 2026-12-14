# U6e-sync: refine and its suite from skills 038909e to 1612da4

Lever: `SYNC_TRAILER=... sh .audit/u5f-sync-skills.sh ~/Developer/skills 038909e 1612da4` (merge 4d1c4f18, second parent = rewritten 1612da4).

- 17 skills commits rewritten; per-commit proof matched author, dates, message, parents and tree under packages/eval.
- Conflicts 2: `evals/README.md` and `evals/skills/fake-cli/promptfooconfig.yaml`. Both kept HEAD (hancrafted:provider ids, no fixed tracing port) and took upstream's `tests: file://cases/*/*.json` and the cases/<suite>/ layout text.
- Conformed in the merge: strip-comments and invert-blocks run on 38 touched .ts paths (10 stripped). The invert script appends three empty describes to a non-test file with no describe; removed by hand from 13 grade.ts and lib files (the gate caught it in verify:commit). Fixed after review: `.audit/u5f-invert-blocks.py` now prints NOOP and writes nothing for a file that is not `*.test.*` or holds no top-level describe.
- Strip policy: 0 removed; 3 kept case files dropped (moved into suite folders upstream); manifest `.audit/u5b-eval-kept-files.txt` updated by the script.
- skills/refine: SKILL.md, CHANGELOG.md, references/review-rubric.md, references/spec.md, scripts/home.test.ts arrived by the merge; docs/ and decision-record changes upstream are outside the kept set.

Suite now: 26 cases (calibration 9, workflow 6, intent 2, explore 2, spec 7; was 15), 26 proof pairs (11 new), 17 fixtures (was 7), 3 new LLM-judge rubrics with live tests (skipped offline).

Checks at 4d1c4f18:
- `npm run gate` PASS (eval-strip, check-skills, test 86.5 s, fake-cli-baseline).
- `hancrafted markdown check --each packages/eval/skills` exit 0, no config change needed.
- `npx vitest run --config vitest.slow.config.ts`: 17 files, 107 tests PASS.
- `node packages/cli/src/main.ts verify build` PASS (adopter-eval 52.4 s).
- `U5D_RUNS=2 sh .audit/u5b-fake-cli-baseline.sh cli dist/hancrafted` SAME, twice.
- `npx vitest run packages/eval/evals/skills`: 37 files, 338 tests PASS.

Planted reds, by hand (plant.sh not used; the plant fix of U6c-5 had not landed), each followed by `git checkout` of the suite:
- fixture claim: delete `fixtures/explore-close-shown/.scratch/refine/2026-12-10-sentence-count/explore.md`; `fixtures.test.ts` RED: `explore-close-shown: phase.sh reads its Session at Phase explore`, expected 'intent' to be 'explore'. A first plant (delete intent.md) stayed GREEN: no claim covers that file.
- proof round: copy `cases/explore/proof/EXP01.good.json` over `EXP01.bad.json`; `layout.test.ts` RED: `runs every code grader of a case on its known-good round ... and its known-bad round (one fails)`, expected [ Array(1) ] to deeply equal [].

No live or paid runs. The U5e live reference (038909e) no longer matches the suite; the U6e live run sets the new one.
