# Init

`hancrafted init` installs the harness into a project: config, tool files, scripts, hooks and dev dependencies. It can show its plan first, install only chosen integrations, or render the whole harness into a separate folder without touching the project.

## Sub-features

- `init-dry-run` prints the planned changes and writes nothing.
- `init-integrations` installs only the named integrations, with no prompt.
- `init-render` writes the full harness and `report.json` into `<out-dir>`, runs no command and leaves the project alone.
- `init-skip` keeps a file that a `write … (unless it exists)` line names, such as `tsconfig.json`, and says `skip`.
- `init-conflict` refuses, with the diff on stderr and exit 1, when a file that a tool owns already differs, and writes nothing.
- `init-yes` installs every integration with no questions.

## How to get to it (user POV)

- `hancrafted init --dry-run [--integrations=<ids>]`.
- `hancrafted init --check`.
- `hancrafted init --integrations=<id>[,<id>...]`.
- `hancrafted init --yes`.
- `hancrafted init render <out-dir> [--packs <pack>,...]`.

## Driving it with drive.sh

Preconditions:

- A new run with a committed git project: `$D exec "$id" -- sh -c 'git init -q && printf "# demo\n" > README.md && git add -A && git commit -qm initial'`.

- **Render.** Run `$D run "$id" -- init render ../rendered`. Exit 0; stdout says `Rendered the greenfield harness <version> into …/rendered/target` and `Report: …/rendered/report.json (133 files, 15 dev dependencies, 5 commands)`. `changes.txt` lists only paths under `./rendered/`, none under `./project/`, and `git-after.txt` equals `git-before.txt`.
- **Dry run.** Run `$D run "$id" -- init --dry-run --integrations=markdown-harness`. Exit 0, stdout starts with `Planned changes (dry run):`, ends with `Dry run — nothing was changed.`, and `changes.txt` is empty.
- **Install one integration.** Run `$D run "$id" -- init --integrations=markdown-harness`. Exit 0 and stdout ends with `Done. Review the changes and commit when ready.` `changes.txt` creates `.gitignore`, `.hancrafted/manifest.json`, `.npmrc`, `.nvmrc`, `harness.config.json`, `markdown-harness.config.yaml`, `package.json`, `package-lock.json` and `tsconfig.json` in `./project/`. A second view: `$D exec "$id" -- cat harness.config.json` lists `"integrations": ["markdown-harness"]`.
- **Skip.** In a new run, commit your own `tsconfig.json` and run `$D run "$id" -- init --integrations=markdown-harness`. Exit 0, stdout has `skip   tsconfig.json (exists, not overwritten)`, and `changes.txt` does not list `tsconfig.json`.
- **Conflict.** In a new run, `$D seed "$id" packages/init/acceptance/cases/init/failure/file-in-the-way`, commit with `$D exec "$id" -- sh -c 'git add -A && git commit -qm initial'`, and run `$D run "$id" -- init --integrations=oxfmt,github-ci`. Exit 1, `stderr.txt` equals the case's `stderr.txt` (`conflict unknown file:.oxfmtrc.json` and its diff), stdout is empty and `changes.txt` is empty.

## Gotchas

- A file in the way is not always a conflict: a seed file (`write … (unless it exists)`) is skipped, and only a file that a tool owns is a conflict.
- `init` without `--dry-run` runs `npm i -D` and reaches the network. npm's cache lands in the run's `home/.npm/`; the snapshot leaves `_cacache` out.
- `--yes` also runs `npx skills`, `gh` and git config commands. Ask first (see Human gates in the skill) and expect minutes, not seconds.
- The render report counts 133 entries, but `rendered/target` holds 126 files and links. The 6 `docs/drive/*` entries carry a `command` (`drive.ts setup`) that render does not run, and one path appears twice. To compare, count the unique `path`s of the report's `files` that have no `command`: `node -e 'const r=require(process.argv[1]);console.log(new Set(r.files.filter(f=>!f.command).map(f=>f.path)).size)' rendered/report.json` prints 126, and `grep -c '^created  ./rendered/target/' changes.txt` prints 126 too.
- `init render` takes its out-dir relative to the current folder. `../rendered` puts it beside `project/`, inside the scratch, where `changes.txt` still sees it.
