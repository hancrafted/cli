# Conflicts and refusals

Every line init or update refuses, with the answer that settled it. Keys in the last column resolve in [sources.md](sources.md).

## How to decide a conflict

A conflict line is `conflict <reason> <kind>:<path>`, followed by its diff. The reasons are `edited` (the tool wrote it, then someone changed it), `deleted` (the tool wrote it, then someone removed it), `unknown` (no record of who wrote it: every differing part on init and on an adopt) and `reshaped` (a JSON value of another type sits where the plan writes) (C02). Read the diff, then take the first answer that holds:

1. **The shipped text already holds what the project's version adds.** Take it: `update --force=<path>`. On init, which has no `--force`, move the file aside with `git mv`, commit, and rerun; when the diff drops any line the project wrote, the operator decides first (K17, K65).
2. **The project's change has a supported home.** Move it there, then take the shipped text: zones go to `zoneGlobs` in `harness.config.json`, which update renders into `.fallowrc.json` (K02, C14); an edited installed skill goes to a skill of the project's own (K14); a script of the project's own goes to another name (K18).
3. **User code calls what the shipped version drops.** Grep for each name the diff removes before you take it (K40).
4. **Otherwise keep it.** `--keep=<path>` records every tool part of that path as the project's until `--force=<path>` takes it back, and write down why (K02, C03). A workflow, script or hook the project wrote stays kept unless the operator decides to replace it (K65, K70).

## Flags

| Rule | Why | Sources |
| ---- | --- | ------- |
| Name every path of one flag in one comma list: `--force=a,b` and `--keep=c,d`. | A binary before U6k kept only the last of two `--force=` flags; the comma form works on every binary. | K39, K46 |
| A bare `--force` beside `--force=<path>` is exit 2. Name each conflicting path in `--force=` instead. | They reach different refusals; a named path takes its tool conflicts too. | K46, C03 |
| A bare `--force` takes only tool conflicts. A union line, a kept part or a skill folder needs `--force=<path>`. | ARCH-009 §1. | C03, K14 |
| `--keep=package.json` keeps every tool part of `package.json`: scripts and dev dependency ranges. Run the `npm install --save-dev` lines it prints for the pinned tools it left out. | A keep works per path, not per part. | C01, K08, K66 |
| A path both kept and forced, `--keep` of a path no tool part owns, or any flag with `--check` is exit 2. | Usage errors. | C03 |
| An edited seed is never written, not under any `--force`; the setup-choice keys `integrations`, `oxlintRules` and `huskyHooks` are the one add-only exception. | The project owns a seed. | C03, K03 |
| Update writes nothing while any conflict stands, and needs a clean git tree to write. | All or nothing. | C04 |

## Exit codes

| Exit | init | update | Sources |
| ---- | ---- | ------ | ------- |
| 0 | applied, or `--check` found nothing to refuse | in sync or applied; offers, kept parts and pending labels may print | C04, C07 |
| 1 | a conflict stands; nothing was written | `--check` found drift, a conflict or a due effect; a write run refused a conflict or a dirty tree; a bare `--adopt` reported | C04, C07 |
| 2 | usage | usage; `--keep` names no tool part; `harness.config.json` missing or its choices unreadable; manifest from a newer binary | C04 |
| 3 | npm, git or the disk failed; put back | npm, the skills installer, git or the disk failed; put back | C04 |

## On init

| Signal | Answer | Sources |
| ------ | ------ | ------- |
| `note: <what> at <where> stays as it is; init does not touch it`, such as ESLint config at eslint.config.mjs | The repo keeps its own linter: leave `oxlint` and `oxfmt` out of `--integrations=`. Removing ESLint or Prettier is the `harness-update` skill's step 3. | K65, C20 |
| `keep   <name> <version> (package-lock.json) is outside <range>, the range hancrafted ships; it is left as is. Run npm install -D "<name>@<range>" to move it.` | The repo declares `<name>` at a version outside the range `vitest` or `mutation` ships; nothing moved it, and the exit code is unchanged. Run the printed command when the repo takes vitest 5, or leave `vitest` and `mutation` out of `--integrations=`. | K79 |
| `conflict unknown file:<tool config>` such as `knip.json` or `.oxlintrc.json` | Decide it as above. When the shipped file covers every line of the project's, move the project's aside with `git mv` and rerun; when the diff drops a line the project wrote, the operator decides; when it must stay, `--keep=<path>`. Settings with a home (`.fallowrc.json` zones) go to `harness.config.json` first. | K17, K65 |
| `conflict unknown file:.github/workflows/<name>.yml` | The project's own CI: `--keep=<path>`. | K65, K70 |
| `conflict unknown json:package.json#/scripts/<name>` | Keep the project's script with `--keep=package.json`, or rename it, make the new name call the old command, delete the original, and rerun. The harness verbs are `verify`, `test`, `lint` and `build`. | K18, K65, K70 |
| `conflict unknown json:package.json#/type` whose diff turns "commonjs" into "module", in a repo with JavaScript files | The project is CommonJS on purpose. Stop and ask the operator: convert first, or leave the repo. Without JavaScript files init takes an npm-init `"type": "commonjs"` as a placeholder and prints no conflict. | K18, C26 |
| `conflict reshaped json:<file>#<pointer>` with `<file>: <pointer> holds ...`, such as package.json: /engines holds "node >= 18", not an object | Rewrite the value into the plan's shape and keep its meaning: `"engines": { "node": ">= 18" }`, a string `allow` as a one-item list, `"permissions": "ask"` as `{ "defaultMode": "default" }`. Commit and rerun. A `package.json` that is not a JSON object is the same refusal, naming `the root`. | K22, K37, C01 |
| `conflict unknown block:<file>#` with a diff of the lines between the harness:begin and harness:end markers | The project wrote text inside the markers. Move the project's lines above or below the markers, delete the block, commit, rerun. Half a pair or a pair twice gives the same line, with the diff of the next row. | K23, K19 |
| `conflict unknown block:<file>#` whose diff's current side is `(cannot be read: <path>: unpaired "<begin>" / "<end>" markers)` or `(cannot be read: <path>: duplicate "<begin>" block markers, refusing to guess which block is ours)`, exit 1, where begin and end are the marker lines | Fix the file so each marker stands alone on its line exactly once, or remove both; commit; rerun. A named block (`# harness:begin <name>`) is not init's. | K19, K72 |
| `conflict obstructed <path>` with `<path> exists and is not a file`, for a folder or another non-file at a harness path | Move it aside, commit, rerun. `--keep` takes no folder. | K19, C25 |
| `conflict linked <path>` with `<path> is a symbolic link, and init does not write through a link; replace the link with the file it points to` | Replace the link with the file it points to, commit, rerun. A link at a path init does not create, such as `vitest.config.ts`, is a `conflict unknown file:<path>` instead. | K19, C25 |
| `conflict command docs/drive/binding.yml exists and ...`, naming the command that would rewrite it | Compare with `hancrafted init render <dir>`; move the project's file aside when the render covers every line of it; when it drops a line the project wrote, the operator decides. | K17, C25 |
| `conflict unknown skill:<name>` for each entry of a lock that pins other commits | `--keep=skills-lock.json` keeps every entry as pinned and runs no install. To take one shipped skill, delete its entry first. | K69, K70 |
| `conflict hooks core.hooksPath` | Move the hooks into `.husky/` and run `git config --local --unset core.hooksPath`, or leave `husky` out. A `.husky` value is husky 8: upgrade to husky 9 first. A global or system value is only a note. A relative value is read from the repository root, `~` is the home folder, and every symbolic link is followed, a linked `.husky` among them, so `<folder>/.husky/_` from the root, when init runs in `<folder>`, is husky's own. | C01, C15 |
| `conflict hooks core.hooksPath` with `core.hooksPath is <value> in this repository, the husky folder of its root; your hooks run from <path>, and husky in <folder> would point git at <hooks> and stop them`, for the root's `.husky/_` and for husky 8's `.husky` alike | Leave `husky` out of `--integrations=`. Do not unset `core.hooksPath`: the root's hooks run from it, and a repository holds one value. | K74, C15 |
| `conflict hooks core.hooksPath` with `the root of this repository declares husky with <declared>; git runs the hooks of one husky folder per repository, ...`, from a folder below the root, where the declaration names the folder `.husky` at the root, the root `prepare` script, or both. It fires while the repository's own `core.hooksPath` is unset (a global or system value alone does not stop it) and while it is the folder's own `<folder>/.husky/_` | Leave `husky` out of `--integrations=`. The root has not installed husky yet, but the next `npm install` at the root points `core.hooksPath` at the folder its `prepare` names (`.husky/_` for `husky`, `<path>/_` for `husky <path>`, and for `husky install` `.husky` under husky 8 or `.husky/_` under husky 9) and stops the folder's hooks. A root `prepare` of `husky <folder>/.husky` already runs husky for the folder and is no conflict. | K76, C15 |
| `conflict hooks folder` with `init in <folder> writes the path <path> into the prepare script and the hooks, and the shell would change a folder name with a quote, $, backtick or backslash` | Rename the folder, or leave `husky` out of `--integrations=`. | K74, C15 |
| `conflict comment core.commentChar` or `conflict comment core.commentString` | Unset the key or set it to `;`, then rerun. A global `#` is no conflict, and neither is a local `#` that a later local `core.commentChar` or `core.commentString` overrides, since git takes the last one it reads. | C01, C16 |
| A recorded `.hancrafted/manifest.json` stops init | Take the update route. | C01 |
| No line: the project's own dev dependency ranges and skills-lock entries | After init, read `package.json` devDependencies and `skills-lock.json` against `hancrafted init render <dir>`; resolve a differing pin or a duplicate tool such as eslint on purpose. | K20, C01 |
| No line: a project below the repository root whose `prepare` is `cd .. && husky <folder>/.husky`, read against `hancrafted init render <dir>`, which shows `prepare: husky` | Not a difference: the render plans for a folder of its own and reports `facts.gitFolder` empty. Compare every other script as usual. | K74, C15 |
| No line: an existing `harness.config.json` is left byte for byte | Settle its keys with [config-fields.md](config-fields.md). | K24 |

## On update

| Signal | Answer | Sources |
| ------ | ------ | ------- |
| `conflict unknown file:<path>` for a file added by hand after init | Compare the hand fix with the shipped file: `--force=<path>` when it covers the fix, `--keep=<path>` when the fix must stay. | K01 |
| `conflict unknown file:evals/harness/<file>` whose diff drops functions | `grep -rnE "<dropped names>" evals skills`. When only the file names them, `--force=<path>`, then delete vendored files nothing imports any more. | K40 |
| `conflict edited file:.fallowrc.json` or another tool config | Move the change to its supported home (zones to `zoneGlobs`), then `--force=<path>`. With no home, `--keep=<path>` and record why. | K02, C14 |
| `conflict edited block:.husky/<hook>#checks` | Take the shipped block, which exits on an earlier failing line: `--force=.husky/<hook>`. | K58 |
| `conflict edited json:package.json#/devDependencies/<name>` | A range the user chose: keep it with `--keep=package.json` (which keeps the scripts too) or take the shipped one with `--force=package.json`. | K08 |
| `conflict deleted <kind>:<path>` | Someone removed a tool part. Keep it gone with `--keep=<path>`, or restore it with `--force=<path>`. | C02, K44 |
| `conflict reshaped <kind>:<file>#<pointer>` on every part of one file | Edit the file back to a JSON object. `--keep=<file>` also clears it but holds every tool part of the file until `--force=<file>`. | K37, C03 |
| `offer <kind>:<seed>` | A seed nobody edited whose template changed. Take it with `--force=<path>` when the new text fits the repo; leaving it is also fine. | C06, K03 |
| A key the template has and the seeded file lacks | Update never adds a key to a seed. Add it by hand with a value for this repo, or `--force=<path>` while the file is still close to the template. | K03 |
| `delete file:.github/workflows/nightly.yml` on a repo whose integrations name `github-ci` | A binary before U6c-5: `--keep=.github/workflows/nightly.yml` and add `nightly` to `integrations`. Later binaries migrate it. | K04, K10 |
| `note: package.json keeps the prepare script <script>, which cannot set git's hooks folder from below the repository root, so the hooks in this folder will not run; set it to <script> and run npm run prepare` after update with --keep=package.json in a folder below the repository root | The kept `prepare` script is the old `husky`, so the hooks are off. Take the shipped script with `--force=package.json`, or edit it by hand, then run `npm run prepare`; update plans that run itself when `core.hooksPath` is unset and the script is the folder pattern. | K74 |
| `note: package.json has no prepare script, so the hooks in this folder will not run; set it to <script> and run npm run prepare` after update with --keep=package.json in a folder below the repository root | The kept `package.json` lacks the `prepare` script, so the hooks are off. Take the shipped script with `--force=package.json`, or add it by hand, then run `npm run prepare`. | K74 |
| `note: hooks are not installed in <folder>; run npm run prepare there` after update --check (exit 0) or update | Git's `core.hooksPath` is not this folder's `.husky/_`, as after `npm ci --ignore-scripts` in a fresh clone or a deleted setting. Run `npm run prepare` in the folder; plain `update` does it too. The check still exits 0. | K74 |
| `keep   <name> <version> (package-lock.json) is outside <range>, the range hancrafted ships; it is left as is. Run npm install -D "<name>@<range>" to move it.` | The repo declares `<name>` at a version outside the range `vitest` or `mutation` ships; nothing moved it, and the exit code is unchanged. Run the printed command when the repo takes vitest 5, or leave `vitest` and `mutation` out of `--integrations=`. | K79 |
| `the <hook> hook skipped <command> on <time> because <tool> was not installed, so <commits> went unchecked; the next <commit> with <tool> installed clears it, or delete <path>` printed after `note: ` by update or update --check (exit 0), and after `warning: ` on stderr by every `verify`, where <commits> is the word commits, followed by since and the head when the marker has one | A commit or push went through while `hancrafted` or `lint-staged` was not on the hook's PATH, so that hook skipped its check and left a marker under the git directory. Run the check by hand (`hancrafted verify commit` for a pre-commit marker, `verify push` for pre-push) on the commits since `<head>` (for pre-push the remote tip before the push, empty without an upstream), put the tool where the hook finds it, then make one commit or push through the hook: a passing run removes the marker, a failing one keeps it, and a manual `verify` never does. A marker that cannot be read prints `the <hook> hook left a marker at <path> that could not be read (<code>); delete it`: fix or delete what sits at `<path>`. Delete the file at `<path>` only to drop the warning knowingly. Each worktree has its own marker. The exit code is unchanged. | K80 |
| `note: hooks are not installed in <folder> because HUSKY=0 is set; run npm run prepare there` | `HUSKY=0` makes husky skip, so update plans no `npm run prepare`. Unset it and run `npm run prepare` in the folder. The exit code is 0. | K74 |
| `note: npm run prepare ran, but core.hooksPath is still not <folder>/.husky/_, so the hooks in <folder> will not run; fix what stopped it and run npm run prepare there` after update | The script ran and git's hooks folder stayed unset: read npm's output, fix what stopped it, run `npm run prepare` in the folder. The exit code is 0. | K74 |
| `kept removed line:.gitignore#<line>` | Nothing when the removal was meant; `--force=.gitignore` puts the line back. | K12 |
| A `create` line for `/.scratch/` in `.gitignore`, which already holds an unanchored .scratch/ line | Run update, commit, then delete the old `.scratch/` line by hand and commit. | K45 |
| `update: a bare --force and --force=<path> cannot be given together`, exit 2 | Drop the bare `--force` and name each path. | K46 |
| `harness.config.json "ciBinary" ...` or `harness.config.json "integrations" names ..., which this binary does not know`, exit 2 | Fix the key in `harness.config.json` with [config-fields.md](config-fields.md). | C09, C10, K63 |

## Skill folders

`.agents/skills/<name>` holds an installed skill; `.claude/skills/<name>` is the link the installer makes to it. A skill folder conflict takes only `--force=<folder>`, never a bare `--force` (K14). Use the folder path the line prints, never the lock key (K32).

| Signal | Answer | Sources |
| ------ | ------ | ------- |
| `conflict edited folder:.agents/skills/<name>` with `the skills install would ...` `put back the version skills-lock.json pins` | An edit to keep: copy the folder to `skills/<name>` (or a new name), drop or rename its lock entry, rerun. An edit to drop: `--force=.agents/skills/<name>`. Dropping someone's work is a human gate. | K14, K07 |
| The same line for a folder nobody edited, holding binary files, or under a lock an older skills CLI wrote | `--force=.agents/skills/<name>` so folder and lock hash agree, then report it as a binary defect. | K16 |
| The same line for a folder with no `SKILL.md` | Move the project's files out and commit, or `--force=<folder>`. | K29 |
| The same line under a lock whose version is 1 | Treat it as an edited folder. Never run `npx skills experimental_install` by hand first: it restores every edited folder without asking. | K31, K27 |
| The same line, coming and going with `LANG` or `LC_ALL`, for file names with letters outside a to z | Run update under the locale the skill was installed with, such as `LANG=sv_SE.UTF-8 hancrafted update`. | K36 |
| `conflict edited folder:.claude/skills/<name>` with `the skills install would ...` `delete it to put a link there` | A real folder made by hand. Keep it under a new name (`.claude/skills/<name>-mine`), or `--force=.claude/skills/<name>`. | K25 |
| `conflict edited folder:.claude/skills/<name>` where the path is a link to a folder of the project's own | Uninstall the skill (`--keep=skills-lock.json` keeps the removal) or rename the folder; `--force=.claude/skills/<name>` relinks it and leaves the folder. | K33 |
| `conflict edited folder:.claude/skills/<name>` from an update with a bare --force and --keep=skills-lock.json under a version 1 lock | Run `update --keep=skills-lock.json` without the bare `--force`. | K35 |
| `conflict edited folder:.agents/skills/<name>` for a lock entry whose sourceType is node_modules | Move the edits to a new skill name, or `--force=<folder>`. Run `npm install` first when the package is gone from node_modules, or the install drops the entry. | K26 |
| `conflict deleted skill:<name>` | The user uninstalled a curated skill. Keep it gone with `update --keep=skills-lock.json`, or bring it back with `update --force`. | K28 |
| `conflict edited skill:<name>` with a diff of that entry of `skills-lock.json` | Someone changed the lock entry by hand, such as its ref. `--keep=skills-lock.json` keeps every entry as pinned; `--force=skills-lock.json` puts back the shipped pin. To run another version of the skill, give it a name of the project's own first. | K07 |

## On adopt

`hancrafted update --adopt` is the route for a repo with a hand-written `harness.config.json` and no manifest (K49, C05).

| Signal | Answer | Sources |
| ------ | ------ | ------- |
| `inferred integrations: ...` | Inferred is not wanted. Judge each with [integrations.md](integrations.md) and write the whole list you keep into `integrations` before any keep run. | K56, K60, K61 |
| `update: --keep names ..., which is not a tool-owned path`, exit 2, from an adopt with --keep | The declared `integrations` lacks the integrations those paths belong to. Declare the whole list. | K56 |
| A line ending `answer with --keep=<path> or --force=<path>` | Keep the project's own work, force what the shipped text covers. | K52, K49 |
| `conflict edited folder:<folder>; answer with --force=<folder>` | A hand-written skill folder: move a skill of your own to another name first, since force replaces it. | K52, K54 |
| `a seed, left as yours and not recorded` | Nothing; settle its keys with [config-fields.md](config-fields.md). | K49 |
| `created` with `a block in <file>` and `unless --keep=<file> holds its file` | The file is the project's around the block; `--keep=<file>` stops the block. | K54 |
| The last line, `adopt: ...; <A> to answer` | Count the `; answer with --` notes, not lines: one skill line can hold two. With `0 to answer`, `update --adopt --force` records the manifest. | K54, K52 |
| A `missing` line for a dev dependency of `package.json` whose spec has no version, noted `created` | When the lockfile already resolves it, add `"<name>": "~<locked version>"` and run `npm install --package-lock-only` before the adopt, so the run installs nothing new. | K62 |
| `update: --adopt takes no --check: ...`, exit 2 | A bare `--adopt` is already the dry run. | K55 |
| `baseBranch` differs in the seed, or the rendered ci.yml triggers on a feature branch | With U6o a declared `baseBranch` wins: declare the branch pull requests merge into. On an older binary detection reads `origin/HEAD`, so in a scratch clone run `git remote set-head origin -d` before the adopt; check `on.push.branches` afterwards. | K80, K57 |
| `harness.config.json sets baseBranch to <value>, which git does not accept as a branch name.`, exit 2 | Set `baseBranch` to the branch pull requests merge into, or remove the key to detect one. | K80 |
| `harness.config.json sets baseBranch to <value>, which names a ref, not a branch.`, exit 2 | Drop the `origin/` or `refs/heads/` prefix: write the branch name alone, such as `"main"`. | K80 |
| A manifest an older adopt recorded; after removing a dev dependency, update --check wants to install it again | Put it back, run a plain `hancrafted update` (it records every union part), commit, then remove it. | K51 |
