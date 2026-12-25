# harness.config.json fields

`harness.config.json` is a seed: init writes it once, and the project owns it after (K24, C12). Update reads the setup choices from it and writes three things into it: `hancraftedVersion` on every run (C13), `nightly` into `integrations` when it migrates a `github-ci` repo (K10), and under `--force` an absent setup-choice key, `integrations`, `oxlintRules` or `huskyHooks` (C03, K03). It adds no other key, so each key a newer binary reads arrives by hand (K03).

## Settle the keys

1. Render the current harness into a folder outside the repo: `hancrafted init render <dir>`. Its `<dir>/target/harness.config.json` holds every key this binary seeds (C01).
2. For each key the render holds and the repo lacks, and for each key below the repo needs, set a value by the table. Keep every value the project already has (K24).
3. Run `hancrafted update`: a change to `integrations`, `ciBinary` or `zoneGlobs` re-renders the files they drive. Commit the config with what update wrote.

## Keys

| Key | Who sets it | Value | Sources |
| --- | ----------- | ----- | ------- |
| `adrPacks` | init; `hancrafted adr sync --pack <id>` | a list of optional packs, such as `["hmod"]`; `[]` for the core pack only. Update stops with exit 2 when it is missing | C09, C07 |
| `integrations` | init; you, on an adopt or to add or retire one | the ids of [integrations.md](integrations.md). An unknown id is exit 2. A declared list replaces the adopt's inference. Add-only under `--force` | C09, K56, C03 |
| `oxlintRules` | init | any of `complexity`, `max-lines-per-function`, `max-params`, `max-depth`, `max-lines` | C18, C09 |
| `huskyHooks` | init | `pre-commit`, `pre-push`; `[]` when the repo's own hook lines run verify | C09, K59 |
| `hooks` | you | the git hooks `verify`'s preflight requires to be installed, such as `["pre-commit"]`; each a lower-case hook name. Absent means `[]`, and the preflight then checks hooks only when `package.json` declares husky in `devDependencies` or a `.husky` folder exists | C22 |
| `ciBinary` | you | `{ "command": "<one line>", "path": "<repo-relative file>" }` when the repo builds hancrafted itself, so CI checks the code under test instead of downloading the release at `hancraftedVersion`. The command runs on the ubuntu runner after `npm ci` and leaves a linux-x64 ELF binary at the path; the path is relative, with no `..`, no glob character and no `${{`. A bad key is exit 2 naming `"ciBinary"`. Remove the key to go back to the release download | K63, C10, C01 |
| `hancraftedVersion` | update | the binary's version; CI downloads that release when `ciBinary` is absent | C13, C01 |
| `baseBranch` | you, else init from `origin/HEAD`, else `init.defaultBranch`, else `main` | the branch pull requests merge into. A declared value wins over detection; one git does not accept as a branch name (`""`, blanks, `bad..name`, a number) or one starting `origin/` or `refs/` is exit 2. On a binary without U6o detection ignores the declared value, so check it in a scratch clone, whose `origin/HEAD` may name a feature branch | C12, C14, K80, K57 |
| `buildScript` | you | the npm script `verify push` and CI run before the build lane; `null` for none | C11, C01 |
| `buildGlobs` | you | the globs whose change makes a push run the build | C11, C01 |
| `extraVerifySteps` | you | `[{ name, command, args?, plans?, lane?, phase?, outputs?, showOutput? }]`, paths under the root with no `..`. `showOutput: true` prints the output of a step that passes, so a warning it prints reaches the log. A step with `outputs` must rewrite each output on every run; a missing or old output gets one retry under `⚠ outputs retry:` and then fails. Two verify runs in one folder never run an `outputs` phase at once: the second waits on the build lock. Put each `bun build --compile` step in its own phase | C01, C11, K64 |
| `testBudgetMilliseconds` | you | the fast-test budget, default 3000 | C11 |
| `mutationMinScore` | you | the nightly gate, default 60, at most 100 | C11 |
| `mutationTimeBudgetSeconds` | you | the pre-push mutation cap, default 300 | C11 |
| `docsGlobs` | init | the Markdown globs of the docs lane; a pull request that changes nothing else skips the CI `unit` and `build` jobs, so leave out Markdown that a test reads | C12, C11 |
| `sourceGlobs`, `jsdocGlobs` | init; you | the files the code ADRs govern, and the files whose exports may carry JSDoc | C12 |
| `zoneGlobs` | you | the fallow zones; update renders `.fallowrc.json` from them, so a zone edit goes here, never into `.fallowrc.json` | C14, K02 |
| `adrExemptions` | you, after the operator accepts | an ADR id to the globs it skips. An exemption is an accepted shortcut: a human gate | C21 |
| `slots` | init | `"off"`; `"on"` or `HANCRAFTED_SLOTS=on` turns the machine-wide CPU pool on | C12, C01 |
| `slotProfile` | you | the slot profile the pool uses: `"shared"` (default, a human also works on the machine), `"agents"` (only agents), or a name in `slotProfiles`. Use one profile in every repository on a machine: a repository on `agents` also uses the cores that `shared` keeps free. `HANCRAFTED_SLOT_PROFILE` wins over it. An unknown name means `shared` | C12 |
| `slotProfiles` | you | `{ "<name>": { cpuPercent?, pushReserve?, toolMaximum?, testMinimum?, testMaximum? } }`, whole numbers. A built-in name changes only the fields it gives; a new name takes the rest from `shared`. The pool keeps at most a sixth of its slots free for pushes, whatever `pushReserve` says, and no step gets more slots than the pool has. A bad value is ignored; `verify --status` names it and prints the slots kept free | C12 |
