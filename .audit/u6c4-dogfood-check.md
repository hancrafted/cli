# U6c-4 dogfood check

Scratch clone: `/private/tmp/claude-501/s/505101373360/scratchpad/u6c4-dogfood` of `~/Developer/refine-dogfood` (HEAD bdc548d; made by binary 0.2.0 at cli ffaa047, no manifest). Binary: `dist/hancrafted` built from this branch at 7e2fed41. `~/Developer/refine-dogfood` was not touched.

## Bug found and fixed on the way

The first `--check` read `replace file:evals/harness/metadata.pure.ts`. That file does not come from init: the dogfood owner added it by hand in c472ce8 (F3/F5), and U6a now ships a file at that path. The first bootstrap took "the oldest commit holding the part" as the base, so the hand-added text was the base, the current file equalled it, and update would have replaced the hand fix silently. This is a hole in design Q1. The base is now read at the init commit only (the first commit that holds `harness.config.json`); a part absent from it has no base. The line is now `conflict unknown file:evals/harness/metadata.pure.ts`. Test: "does not trust the text of a file the user added by hand after init". Side effect: the pre-init `package.json` scripts case reads right too (base is init's text, not the user's earlier one).

## `update --check` (exit 1), every line

| line | class | why |
|---|---|---|
| inferred integrations: all 16 | expected | init --yes full preset; the tree holds distinctive parts of each |
| inferred oxlintRules: all 5; inferred huskyHooks: pre-commit, pre-push | expected | `.oxlintrc.json` rules, `.husky/*` harness blocks |
| bootstrap: base of 125 part(s) from git history, 14 have none | expected | 14 = parts U6a added (grader files, example skill, eval script) plus the hand-added metadata.pure.ts |
| create json:harness.config.json#/integrations, #/oxlintRules, #/huskyHooks | expected | Q6 keys, add-only |
| offer file:tsconfig.json (include gains evals, skills) | expected | U6a tsconfig include; seed, unedited, so an offer; written only with --force |
| conflict edited file:.fallowrc.json (evals/harness/**/*.ts missing from knip entries/ignore list) | expected | hand fix F6; refused, diff shown |
| conflict unknown file:evals/harness/metadata.pure.ts | expected | hand fix F3/F5 vs U6a's shipped file; refused (was a silent replace before the fix above) |
| create evals/harness/tool-call.types.ts, evals/harness/README.md | expected | U6a grader kit |
| create skills/example/SKILL.md, evals/skills/example/{promptfooconfig.yaml, cases/example.json, graders/code/echoes-the-message/grade.ts, grade.test.ts} | expected | U6a eval integration example |
| replace json:package.json#/scripts/check:docs | expected, worth a look | unedited tool script, shipped text changed: the learnings drive check pieces are gone from the template (the 0.2.0 text had `... learnings check`). `.agents/skills/learnings` stays in the repo, so that check no longer runs |
| create json:package.json#/scripts/eval | expected | U6a eval integration |
| record .hancrafted/manifest.json | expected | first update records the manifest |
| summary: 14 change(s), 0 effect(s), 1 conflict(s) -> 13 / 2 after the fix | expected | |

No line was a bug after the fix. Note on exit: `--check` on a manifest-less repo always exits 1, because writing the manifest counts as a change. The design row said "exits 0 today"; it holds only once a manifest exists.

## `update` (real run)

1. `update`: exit 1, "nothing was changed" (2 conflicts), tree clean, nothing written.
2. `update --keep=.fallowrc.json --force=evals/harness/metadata.pure.ts`: exit 0, 14 changes, 0 conflicts. Written: 3 config keys, the manifest, the grader kit additions, the example skill and eval files, the package.json scripts (check:docs replaced, eval created), metadata.pure.ts (the hand fix, taken only because `--force` named it). Not written: tsconfig.json (offer), .fallowrc.json (kept).
3. Committed, then `update`: exit 0, "update: already at 0.2.0", no write; `update --check` exit 0. Only the standing `offer tsconfig.json` and `kept .fallowrc.json` lines print.

## Not covered

- Parts the 0.2.0 binary wrote and the current binary no longer ships cannot be found without a manifest, so they are never retired in a bootstrapped repo.
- Skill parts (skills-lock) are excluded from the bootstrap until U6c-5; the second run therefore records no skill entries.
- The formatter fixed point: the dogfood init commit matched the render byte for byte, so nothing needed reformatting. Nothing in canonical or digest handles a template that is not an oxfmt fixed point; T8 (U6c-6) is the guard.
