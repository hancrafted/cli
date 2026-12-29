# Sources

Every row of this skill cites a key from this file. `K` keys name an entry of the setup knowledge log, `packages/init/docs/reports/setup-knowledge.md` in the hancrafted cli repository, by its heading. `C` keys name a file of that repository. A test of the cli repository (`packages/eval/evals/skills/hancrafted-setup/sources.test.ts`) fails when a heading or a path here no longer exists, when a knowledge entry has no key, or when the skill cites a key this file lacks.

Use: `compiled` means the skill applies the entry; `superseded by Kxx` means a later entry replaces its signal or its advice; `cli repo only` means the entry is about the cli repository's own tooling and no adopter meets it.

## Knowledge entries

| Key | Entry | Use |
| --- | ----- | --- |
| K01 | A file the user fixed by hand after init conflicts with a newly shipped file | compiled |
| K02 | A tool-owned config the user edited | compiled |
| K03 | A new template key in a seeded file | compiled |
| K04 | An older repo whose saved integrations predate a module split | superseded by K10 |
| K05 | A repo whose example suite still has the flat cases layout | compiled |
| K06 | The skills installer skips a skill that is already installed | compiled |
| K07 | A skill folder the user edited blocks a reinstall | compiled |
| K08 | A dev dependency spec the binary ships | compiled |
| K09 | A dev dependency the binary no longer ships | compiled |
| K10 | Saved integrations from before the nightly split | compiled |
| K11 | The tracker labels could not be created by gh | superseded by K15 |
| K12 | Union entries of a manifest that predates union records | compiled |
| K13 | A retired skill leaves its agent link | compiled |
| K14 | An installed skill folder the user edited, when the skills install is due | compiled |
| K15 | The tracker labels could not be created by gh (revised) | compiled |
| K16 | A skill folder that holds binary files, or a skills-lock.json entry with an old-style hash | compiled |
| K17 | init on an existing repo meets a file the harness would write that already differs | compiled |
| K18 | init on an existing repo meets a package.json script or value that differs | compiled |
| K19 | init on an existing repo has a path that is not plain text, or a marker it half matches | compiled |
| K20 | init on an existing repo has devDependencies or skills-lock entries of its own | compiled |
| K21 | Correction: the signal for a marker init half matches | superseded by K72 |
| K22 | init on an existing repo has a JSON value of another type where the plan nests or lists | compiled |
| K23 | init on an existing repo has a managed block of its own with other text | compiled |
| K24 | init on an existing repo has a harness.config.json already | compiled |
| K25 | A real folder at .claude/skills/<name> of a skill the install restores | compiled |
| K26 | A real folder of a node_modules skill entry the sync would replace | compiled |
| K27 | skills-lock.json is still version 1 when an install is due | superseded by K31 |
| K28 | A curated skill the user uninstalled | compiled |
| K29 | A skill folder that lost its SKILL.md but still holds files | compiled |
| K30 | npm writes ~ for the dev dependencies the binary installs, whatever the user config says | superseded by K34 |
| K31 | skills-lock.json is still version 1 when an install is due (revised) | compiled |
| K32 | A skill whose lock key is not its folder name | compiled |
| K33 | A .claude/skills/<name> link that points at a folder of the user's own | compiled |
| K34 | npm writes ~ for the dev dependencies the binary installs, whatever the user config says (revised) | compiled |
| K35 | update --force --keep=skills-lock.json under a version 1 lock refuses a .claude/skills copy | compiled |
| K36 | A version 1 skill folder reads as edited in one shell and not in another | compiled |
| K37 | A JSON file that is not an object, or does not parse | compiled |
| K38 | A plant run prints put back: <file> | cli repo only |
| K39 | Two conflicts need two paths in one flag | compiled |
| K40 | A hand-vendored kit file whose shipped version drops functions | compiled |
| K41 | The skills .gitignore line hides a suite's fixture sessions | compiled |
| K42 | Rubric live tests copied from packages/eval | compiled |
| K43 | Run refine offline before a paid run | compiled |
| K44 | The example skill update writes is ungoverned | compiled |
| K45 | An older init's unanchored .scratch/ line in .gitignore | compiled |
| K46 | A repeated --force=<path>, or a bare --force beside one | compiled |
| K47 | hancrafted eval exits 1 when the filters select no row | compiled |
| K48 | refine Project setup and the anchored .scratch line (U6k review) | compiled |
| K49 | A repo with a hand-written harness.config.json and no manifest | compiled |
| K50 | Real npm runs during an adopt | compiled |
| K51 | A manifest an adopt recorded before the U6g fix round | compiled |
| K52 | The bare adopt report says which parts need an answer | compiled |
| K53 | Where the union presence record is decided | cli repo only |
| K54 | Reading answer notes and block notes in an adopt report | compiled |
| K55 | `update --adopt --check` is a usage error, with or without --keep or --force | compiled |
| K56 | Adopting a repo with a hand-written harness.config.json: declare the whole integration list | compiled |
| K57 | A clone of the repo reads origin/HEAD as the base branch | compiled |
| K58 | Declaring husky on a repo whose hooks already run a check | compiled |
| K59 | Declaring husky on a repo that runs verify from its own hook lines | compiled |
| K60 | agent-docs is inferred on a repo that writes its own agent docs | compiled |
| K61 | fallow with the hmod pack writes files a hand-written fallow config never reads | compiled |
| K62 | An integration ships a dev dependency with no version | compiled |
| K63 | CI should run the binary built from the commit, not the pinned release | compiled |
| K64 | Two `bun build --compile` steps in one verify phase can write each other's binary | compiled |
| K65 | init on an existing repo: judge first, keep what the project owns, then write | compiled |
| K66 | init --keep runs none of the plan's commands | compiled |
| K67 | Scratch clones keep the repo's own hooks | superseded by K71 |
| K68 | `markdown check --each skills` fails in the skills repo before and after init | compiled |
| K69 | A skills-lock.json that pins other commits conflicts per skill | compiled |
| K70 | init on a repo that already has its own CI, scripts and pinned skills needs an explicit --integrations and --keep | compiled |
| K71 | A local core.hooksPath set to /dev/null in a scratch clone stops a later init with husky | compiled |
| K72 | Correction: init reports a half or doubled marker pair as a conflict with exit 1 | compiled |
| K73 | init in a subfolder of a repository whose root runs husky conflicts on core.hooksPath | superseded by K74 |
| K74 | init with husky in a subfolder writes husky's subfolder pattern, and a root that runs husky still conflicts | compiled |
| K75 | init with husky and neither oxlint nor oxfmt wrote an empty .lintstagedrc.json that fails every commit | compiled |
| K76 | init in a subfolder of a clone whose root declares husky but has not installed it conflicts on core.hooksPath | compiled |
| K77 | verify ran archgate in a repo that never chose archgate and refused every commit | compiled |
| K78 | update rewrites the generated workflows to actions pinned by commit SHA | compiled |
| K79 | vite and vitest ship at ranges, and a locked version stays where it is | compiled |
| K80 | The declared baseBranch wins over origin/HEAD | compiled |
| K81 | a hook that skips a missing tool leaves a marker that verify and update report | compiled |
| K82 | Installing the binary with install.sh, and a failed sum check in the generated CI install step | compiled |
| K83 | The generated CI build job has no bun when ciBinary builds with bun | compiled |
| K84 | The Security workflow fails on cross-spawn 7.0.6 that promptfoo 0.127.0 pulls in | compiled |
| K85 | The generated Install hancrafted step fails on one network error with a bare fetch failed | compiled |

## Code and documents

| Key | Path | What it holds |
| --- | ---- | ------------- |
| C01 | `packages/init/README.md` | init on an existing repository, the integrations, the verify plans, `harness.config.json` keys, the build lock |
| C02 | `.archgate/adrs/ARCH-008-update-ownership-policies-and-decision-table.md` | the policies, the conflict reasons and the decision table |
| C03 | `.archgate/adrs/ARCH-009-what-force-and-keep-take.md` | what a bare `--force`, `--force=<path>` and `--keep=<path>` take, and the refusals no flag takes |
| C04 | `.archgate/adrs/ARCH-012-update-apply-order-and-exit-codes.md` | all-or-nothing apply, the clean-tree rule and the exit codes |
| C05 | `.archgate/adrs/ARCH-013-update-adopt.md` | the adopt report and its write run |
| C06 | `packages/init/src/update/help.pure.ts` | the `hancrafted update` usage text |
| C07 | `packages/init/src/command/help.pure.ts` | the `hancrafted init` usage text |
| C08 | `packages/init/src/plan/plan.types.ts` | the integration ids |
| C09 | `packages/init/src/update/choices.pure.ts` | how update reads `integrations`, `adrPacks`, `oxlintRules`, `huskyHooks` and `ciBinary` |
| C10 | `packages/init/src/plan/ci-binary.pure.ts` | the rules for a valid `ciBinary` |
| C11 | `packages/verify/src/plan/config.pure.ts` | the verify keys of `harness.config.json` and their defaults |
| C12 | `packages/init/src/plan/build-plan.pure.ts` | the `harness.config.json` seed init writes |
| C13 | `packages/init/src/update/parts.pure.ts` | `hancraftedVersion` as a tool part update rewrites |
| C14 | `packages/init/src/detect/facts.pure.ts` | update reads `zoneGlobs` to render the fallow config |
| C15 | `packages/init/src/command/hooks-path.pure.ts` | the `conflict hooks core.hooksPath` refusal |
| C16 | `packages/init/src/command/comment-char.pure.ts` | the `conflict comment <key>` refusal |
| C17 | `packages/init/src/command/init-command.impure.ts` | the `skipped:` list after an init with `--keep` |
| C18 | `packages/init/src/integrations/oxlint.pure.ts` | the five clean-code rules |
| C19 | `packages/eval/evals/README.md` | `hancrafted eval`, stand-in CLIs and the live-run guard |
| C20 | `packages/init/skills/harness-update/SKILL.md` | the hand migration off ESLint, Prettier and a 0.1.x harness |
| C21 | `.archgate/adrs/HCODE-006-escalated-tech-debt.md` | an `adrExemptions` glob is an escalated shortcut |
| C22 | `packages/verify/src/plan/config.pure.ts` | the `harness.config.json` keys verify reads, `hooks` among them |
| C23 | `packages/init/src/integrations/markdown-harness.pure.ts` | the commands of the `check:docs` script per integration |
| C24 | `packages/init/src/integrations/vitest.pure.ts` | the vitest configs, the timeout scale and the `test` scripts |
| C25 | `packages/init/src/command/judge.impure.ts` | the `conflict obstructed`, `conflict linked` and `conflict command` refusals of init |
| C26 | `packages/init/src/plan/npm-placeholders.pure.ts` | an npm-init `type` and `main` read as placeholders only in a repo with no JavaScript files |
| C27 | `packages/init/src/integrations/husky.pure.ts` | the husky prepare script and hook blocks, the subfolder pattern included |
| C28 | `packages/verify/src/snapshot/hook.impure.ts` | where `verify commit\|push --from-hook` runs its steps in a temporary worktree, in the folder below the root when it runs there |
