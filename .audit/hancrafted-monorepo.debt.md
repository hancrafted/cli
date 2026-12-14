# Accepted shortcuts

Each entry records an accepted shortcut: its cost, how to undo it, and the unit that removes it. HCODE-006 section 2 requires the removing unit to be open in `hancrafted-monorepo.todo.md`.

## D1 Claude adapter SessionStart delay

- Where: `packages/eval/evals/harness/adapters/claude.ts`, `SESSION_START_DELAY` and the `--settings` argument.
- What: a live Claude run carries a two-second `sleep` SessionStart hook so the CLI's spans nest under the run's span. It was tracked upstream as hancrafted/skills issue 193.
- Cost: two seconds of wall clock per live Claude row; a reader of the adapter sees a magic hook.
- Undo: delete the constant and the two arguments once the CLI nests its spans without the hook.
- Removing unit: U5c2, which rewrites the adapter's spawn onto the kernel ports and either drops the delay or re-records it.

## D2 Node builtins and process globals in the eval harness

- Where: `.oxlintrc.json` overrides naming `packages/eval/evals/harness/{adapters/claude.ts, cli-agent.ts, process.ts, proof.ts, results-folder.ts, workspace.ts, promptfoo/cli.ts, promptfoo/results-reader.ts}` and `packages/eval/skills/refine/scripts/test-helpers.ts` for `no-restricted-imports`; `phoenix/export.ts`, `process.ts`, `promptfoo/{cli,judge-provider,provider}.ts`, `strip-git-env.setup.ts` and `test-helpers.ts` for `no-restricted-globals` and `no-restricted-properties`.
- What: the harness reads the process and imports `node:` builtins directly, which the repo bans outside `packages/host`.
- Cost: nothing stops these files growing more ambient reads; every other eval file is held to the ban.
- Undo: delete the three override entries after the files take their effects through kernel ports.
- Removing unit: U5c2.

## D3 run.slow.test.ts left out of the slow lane

- Where: `vitest.slow.config.ts`, the `eval` project's `exclude`.
- What: `packages/eval/evals/harness/promptfoo/run.slow.test.ts` (8 tests) fails in place: `cli.ts` and `workspace.ts` find the repo root with `git rev-parse --show-toplevel`, which is the monorepo root here, not `packages/eval`. Fixing it is the root-and-skill-source change of U5c2, not a one-line lookup.
- Cost: the promptfoo entry point (`cli.ts`) has no slow-lane test until U5c2.
- Undo: delete the `exclude` entry.
- Removing unit: U5c2.

## D4 Three eval files read their own location

- Where: the `EXEMPT` list of `.archgate/adrs/ARCH-004-embedded-assets-through-the-generated-manifest.rules.ts`: `harness/adapters/fake.ts` (path of `fake-cli.sh`), `harness/phoenix/export.ts` (eval folder) and `skills/refine/scripts/test-helpers.ts` (the refine scripts folder, a test helper that is not a `.test.ts`).
- What: each reads `import.meta.dirname` or `import.meta.url`, which ARCH-004 section 3 bans outside `packages/host` and test files. The compliant route, `sourceTreeRoot()` from host, adds an eval to host edge that ARCH-003 forbids (eval depends only on kernel), and widening the graph is the operator's decision.
- Cost: three files can keep reading the source tree, which the compiled binary lacks; `hancrafted eval` cannot ship until they use the Assets port.
- Undo: delete the three `EXEMPT` entries and take the files from the Assets port.
- Removing unit: U5c2.

## D5 fixture-folder.ts resolves against the working directory

- Where: the `.oxlintrc.json` override that turns `hancrafted-imports/no-path-resolve` off for `packages/eval/evals/harness/fixture-folder.ts`.
- What: `fixtureFolder` calls `path.resolve` so a relative `EVALS_SKILL_DIR` resolves against the working directory, which its edge test pins. The U5c1 fix widened the `path.resolve` ban from a named import to any member access, and this is the one call it found that reads the working directory on purpose.
- Cost: one harness file keeps an ambient read of the working directory.
- Undo: delete the override once the provider hands `fixtureFolder` an absolute skill folder from a kernel port.
- Removing unit: U5c2.
- Acceptance: escalated to the operator in the U5c1 fix report and not yet accepted (HCODE-006 section 1.2); the fence keeps the behaviour the file had before the ban widened.
