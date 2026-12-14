# U6c design: `hancrafted update`

Status: design for the operator's review. No code is written. Prototype and evidence are in this folder (`classify.mjs`, `render/`, `render2/`, `repo/`).

Goal: bring a repo made by `hancrafted init`, possibly by an older binary, up to the current binary's templates, ADR packs, grader kit and pinned skills. The requirements are these. A second run writes nothing. Tool-owned content is replaced. Seeded content and user edits are never overwritten silently: update shows a diff and refuses without `--force`. `--check` reports drift with exit 1 and writes nothing.

The smallest change that meets it reuses init's planner, which already renders the current harness for a project's facts. It adds a record of what the tool last wrote, so a three-way comparison (shipped, current, last written) can tell an older template from a user edit. The record is bootstrapped from git history for repos made before U6c.

## 1. Data shape

### 1.1 Parts: one unit of ownership

Today the render report mixes two things in one `Ownership` value (`tool | seeded | block | merged | lines | symlink | script`, render/report.types.ts): *where* content sits in a file, and *what the tool may do* to it. Update splits them. A **part** is the smallest piece of a repo that one owner controls.

```ts
type RelPath = string & { readonly __brand: 'RelPath' };      // repo-relative, posix
type PartKey = string & { readonly __brand: 'PartKey' };      // `${kind}:${path}${selector}`, stable, sortable
type Digest  = string & { readonly __brand: 'Digest' };       // `sha256:<hex>` of the part's text, CRLF folded to LF

type Locator =                                                // where the part lives; each kind has extract() and inject()
  | { kind: 'file';     path: RelPath }
  | { kind: 'block';    path: RelPath; name: string; comment: 'html' | 'hash' }   // harness:begin/end body
  | { kind: 'json';     path: RelPath; pointer: string }      // RFC 6901: /scripts/verify, /devDependencies/archgate, /hancraftedVersion
  | { kind: 'jsonItem'; path: RelPath; pointer: string; item: string }           // a member of a JSON array (settings allow list)
  | { kind: 'line';     path: RelPath; line: string }         // .gitignore, .gitattributes
  | { kind: 'link';     path: RelPath }                       // symlink; the text is its target
  | { kind: 'skill';    name: string };                       // skills-lock entry plus the installed .agents/skills/<name>/ tree

type Policy =
  | 'tool'    // update replaces it when the current text is what the tool last wrote
  | 'seed'    // update creates it when absent and never replaces it (see 1.3 for "offer")
  | 'union';  // add-only: update adds it when absent and never removes or replaces it (lines, array items)

type Shipped = { readonly text: string } | { readonly retired: true };

interface Part {
  readonly key: PartKey;
  readonly locator: Locator;
  readonly policy: Policy;
  readonly shipped: Shipped;      // what this binary wants; `retired` for a part recorded in the manifest that it no longer ships
}
```

The mapping from today's owners is mechanical. `tool` is file+tool. `seeded` is file+seed. `block` is block+tool. `merged` is json+tool for scalars and jsonItem+union for array members. `lines` is line+union. `symlink` is link+tool. `script` (files a runCommand writes, such as docs/drive/*) is file+seed, created by its command. Scripts from `mergePackageJson` are json+tool at `/scripts/<name>`. A dev dependency from `installDeps` with a range (`archgate@~0.62.0`) is json+tool at `/devDependencies/<name>`. One without a range (`husky`) is json+seed, because npm picked the range. Each skills-lock entry is skill+tool.

Kinds differ only in two functions. `extract(locator, fileText) → string | undefined` reads a part. `inject(locator, fileText, text | undefined) → fileText` writes or removes it. The observer, the git bootstrap and the writer all use the same pair. The existing pure helpers already hold most of `inject`: `applyManagedBlock`, `appendedText`, the JSON merge, and the symlink step.

**Amendment after the U6c-1 review.** The pair has these contracts, and U6c-3 relies on each.

- `inject` returns `string | undefined`, and `undefined` means delete the file. A removed file or link part, a file whose only content was the removed block, and a removal from a file that does not exist all return `undefined`.
- `extract` reads a part in its canonical form: a block body without its edge newlines, a JSON value as compact `JSON.stringify`, a line trimmed, with LF line endings. Shipped text is often not in that form (every husky body ends in a newline, merged JSON is printed at two spaces). So `canonical(locator, text) = extract(locator, inject(locator, undefined, text))` is the shipped side of every comparison: `decide` compares `digest(canonical(shipped))` with `digest(current)`, and `record` stores `digest(canonical(shipped))`. A shipped text that does not read back (an array item whose text is another item) throws. For every file, `extract(inject(file, text)) === canonical(text)`; canonical.test.ts checks it over init's real plan.
- Block markers match whole lines. A block name with two begins or two ends, an end above its begin, or a begin with no end is refused with an error; extract does not read the first block or report the block missing.
- An in-file edit keeps the file's layout: its byte order mark, its line ending (the first line break decides; a mixed file is written in that ending), and for JSON its printer. A JSON file in init's printer shape stays in it; any other keeps its first indent (compact when it has none) and its final newline or lack of one. An edit that changes nothing returns the file byte for byte.

**Rule for parts that share a file.** A file part (a seed such as `harness.config.json`, or a tool file) can hold other parts: the tool part `/hancraftedVersion`, a managed block in a seeded `AGENTS.md`. Each nested part decides on its own. The file part's text, on both sides, is the file with every nested part removed: `nestParts(parts)` puts the locators of the other parts at the same path (skills at `skills-lock.json`, links excluded) on the file part as `nested`, and `extract` of a file part removes them with `inject(inner, text, undefined)` before it returns. `canonical` then masks the shipped seed the same way. So a seed the user never touched still reads as ours after its tool part moved on, and the seed's digest never follows the tool part. If removing a nested part fails (the user broke the seed's JSON), extract returns the whole text, which reads as theirs, so the seed is left. U6c-3 must:

1. Build every Part list through `nestParts` before it decides.
2. Apply a file part before the parts nested in it, in one pass over the file text: the file part writes its whole shipped text (nested parts included), then each nested part injects into the result, which is a no-op when the shipped values agree.
3. Report a nested tool part whose host file the user deleted as conflict `deleted`, as `decide` returns. The host seed itself is left.

**Manifest read order.** `parseManifest(text, binary)` checks the writer before anything else and throws `ManifestAheadError` when the writer is newer than the binary, so a manifest with fields or a schema this binary does not know reports "last updated by hancrafted X; this binary is Y" (exit 2). Build metadata (`+sha`) is ignored when versions are compared. Part keys percent-escape `%`, `#` and `=` in every component, so no two locators share a key.

### 1.2 The manifest: what the tool last wrote

`.hancrafted/manifest.json`, committed and tool-owned. It holds only digests and never content, so it stays small and leaks nothing.

```ts
interface Manifest {
  readonly schema: 1;
  readonly writer: string;                       // HANCRAFTED_VERSION of the binary that last wrote it
  readonly parts: Readonly<Record<PartKey, Recorded>>;   // sorted keys; no timestamps, so a second run is byte-identical
}
type Recorded =
  | { readonly policy: 'tool' | 'seed'; readonly digest: Digest; readonly tree?: Digest }  // tree: skill parts only
  | { readonly policy: 'kept' };                 // the user took this tool part over (`--keep`); update skips it
```

Union parts are not recorded. They are add-only, so nothing ever needs their provenance.

**Invariant (found by the prototype):** the manifest records only text the tool wrote, or current text that already equals the shipped text. A refused conflict, a kept seed and an offer keep their old digest. The first prototype recorded `sha(current)` for a conflicting file. On the next run, the user's edit read as "ours" and was replaced silently. Planted red 2 guards this.

### 1.3 The decision: one pure table

```ts
type Provenance = 'absent' | 'ours' | 'theirs' | 'unknown';  // current vs base: missing | digest equal | digest differs | no base

type Decision =
  | { readonly do: 'none' }                                  // current equals shipped; record the digest if missing (adopt)
  | { readonly do: 'create' | 'replace' | 'delete' }
  | { readonly do: 'conflict'; readonly why: 'edited' | 'deleted' | 'unknown' }  // refused without --force; diff shown
  | { readonly do: 'offer' }                                 // seed untouched since seeded, shipped seed changed; diff shown
  | { readonly do: 'leave' }                                 // the user's seed, or a kept part; never written

function decide(part: Part, current: string | undefined, base: Recorded | undefined): Decision;   // pure, total
```

| shipped vs current | policy | provenance | decision | with `--force` |
|---|---|---|---|---|
| equal | any | any | none (adopt digest) | none |
| text, current missing | tool, seed | no base | create | create |
| text, current missing | tool | base recorded | conflict `deleted` | create |
| text, current missing | seed | base recorded | leave (the user deleted their seed) | leave |
| text, differs | tool | ours | replace | replace |
| text, differs | tool | theirs | conflict `edited` | replace |
| text, differs | tool | unknown | conflict `unknown` | replace |
| text, differs | seed | ours | offer | replace |
| text, differs | seed | theirs, unknown | leave | leave |
| text | kept | (any) | leave | leave (`--force <path>` re-attaches) |
| retired | tool | ours | delete | delete |
| retired | tool | theirs | conflict `edited` | delete |
| retired | seed | any | leave; drop the record | same |
| text, line or item missing | union | n/a | create | create |

`--force` never writes a seed the user edited, because nothing else owns that text. It never writes a dev dependency under seed policy either.

## 2. Decisions on the open questions

### Q1. How does update know what an older binary wrote?

**Decision: the manifest from 1.2, written by init and update. Repos made before the manifest bootstrap their base from git: the part's text in the oldest commit that contains it.**

Evidence. `hancrafted init render` run from the dogfood repo's init commit (5526a96, scratch clone) reproduces it exactly: 66/66 tool files, 8/8 seeds, 6/6 blocks and 17/17 links are identical. The two `merged` files differ only because the render writes the patch, not the merged file. So init's planner is deterministic in (answers, facts, bundle), and init's first commit is a faithful record of what init wrote. Init never commits (init-command.impure.ts:93), and it demands a clean tree, so the next commit holds its output. In the prototype, the git baseline turned two changed templates into `replace` and a committed user edit into `conflict`, with no manifest. With the history stripped, all three became `conflict unknown`.

The base lookup is `git log --format=%H -- <path>`, walked from the oldest commit to the first one whose file text yields the part through `extract`. It costs about one `git show` per part and runs once per repo, on the first update. Afterwards the manifest is the base.

Residual risk of the bootstrap: a user who edited init's output before the first commit gets that edit read as "ours", and it is replaced. Update prints every replaced path, the tree was clean before the run, and `git diff` shows and reverts it. It can happen only once per repo.

Rejected:
- **Render the older version.** The binary embeds only its own templates. `HANCRAFTED_VERSION` is `0.2.0` across every commit so far, so a version cannot name a template set. No release exists to download (u6-grounding A). Building an old binary at update time needs the source tree.
- **Embedded table of every shipped digest.** Templates depend on answers and facts (ci.yml on the branch, mutation and archgate), so the table is combinatorial. It also cannot be built before releases exist.
- **Compare with the current render only.** This cannot tell an older template from an edit. Every template change would refuse, and the update would end in `--force` every time, which teaches users to clobber.
- **Git as the only record, with no manifest.** After the first update the oldest commit is still init's text, so the update's own output reads as "theirs". Marking update commits would mean update commits, or a trailer the user can drop.

### Q2. How is a user edit in a tool-owned file told apart from an older template?

**Decision: by digest against the base.** If current equals the base, the text is what the tool wrote: an older template, so replace it. If current differs from the base, the user changed it: conflict. Digests fold CRLF to LF, so a Windows checkout with autocrlf is not an edit (planted red 7).

Found risk: **the formatter**. The generated `.lintstagedrc.json` runs `oxfmt --write` on staged `*.{json,md,yml,yaml}`. A tool file that is not an oxfmt fixed point would be reformatted on commit and read as a user edit on the next update. The dogfood init commit matches the render byte for byte, so today's templates look stable (inferred, since a hook may not have run on that commit). Update cannot hash a formatted form without running oxfmt, so the fix belongs upstream: a test that every tool-owned and seeded file init renders is an oxfmt fixed point (T8). The manifest is compared parsed, never byte for byte, so reformatting it is harmless.

### Q3. Package, or init subcommand?

**Decision: the code lives in `packages/init` (`src/update/`). It is exposed as the top-level command `hancrafted update` through a second factory, `createUpdateCommand`, in `init/src/index.ts`.**

Update is init's planner plus a different reconciler. It needs `planHarness`, the registry, `Action`, the apply executors, the rollback and the tree guard. Every one of those is internal to init.

Rejected:
- **A `packages/update` workspace.** It would need init's impure executors through `init/contract`. The contract holds only types and constants (sketch §1), so that means a new domain → domain edge, `update → init`, which the sketch forbids ("never domain ↔ domain beyond init → adr/contract | verify/contract"). It would also duplicate the planner.
- **`hancrafted init update`** (like `init render`). This needs no kernel or cli change, but the operator and the U6 todo name `hancrafted update`, and "init" reads as one-shot. It stays available as an alias at zero cost if the operator prefers no kernel change.

Sketch amendments (need the operator's acceptance): §2 `CommandName` gains `'update'`. §1 table: init "plans, applies and updates the harness". `init/src/index.ts` exports two command factories.

### Q4. How does update compose `adr sync`, skills, the grader kit and npm?

- **ADR packs: in process, as parts, not by running `adr sync`.** Update takes `planPacks(...).desired` through `adr/contract` (an existing edge): its files become tool parts, its seeds seed parts, its links link parts, its domains json parts of `.archgate/config.json`, and its `retire` stems retired parts. One change makes this possible. The archgate integration plans the *full* desired set, not `bundle.adrSync.changes`, which is a diff against the observed tree. The plan then depends only on (answers, facts, bundle), which update needs. Init is unaffected: identical text is not a conflict (conflicts.pure.ts:59). Running `adr sync` would replace an edited pack ADR without refusal (plan.pure.ts `write why:'differs'`), which breaks the requirement. `adr sync` keeps its meaning, "make .archgate match the packs", as the explicit overwrite path. After it, update sees current equal to shipped and adopts the digest, so the two never fight.
- **Skills: skill parts.** The shipped part is the curated `skills-lock.json` entry. User entries that are not curated are never touched, and skills-lock.json stays seeded as a file. The `tree` digest is a hash of the installed `.agents/skills/<name>/` (sorted relative paths plus LF-folded contents), taken after install. A changed entry whose installed tree matches the recorded `tree` is rewritten in the lock, and the skill is reinstalled. A tree that differs means the user edited an installed skill: conflict. A retired curated skill that is "ours" loses its lock entry and its folder.
- **Grader kit (U6a): nothing special**, provided U6a writes the kit as `writeFile overwrite: true` (tool) into a folder adopters import from and do not edit. This is a requirement on U6a.
- **Effects** (commands) run only when state says so, never because "this run changed something". That keeps them idempotent across a crash:
  - `npm install` when `package-lock.json`'s root `devDependencies` differ from `package.json`'s;
  - `npx skills@1.9.1 experimental_install` plus LF normalisation when any shipped skill's installed tree is missing or differs from its recorded `tree`;
  - drive setup only when its seed outputs are missing (create semantics);
  - `ensureLabels` when the shipped label set's digest differs from the recorded `labels` digest (a manifest entry, since GitHub cannot be observed offline);
  - `npx husky` and the `core.commentChar` git config: idempotent, and run with `npm install`.
  - `--check` lists the effects it would run and runs none.

### Q5. Files a newer binary no longer ships

Each recorded part that is absent from the shipped set becomes a `retired` part. A tool part that is "ours" is deleted. A block is removed with its markers. A script key is removed. A tool part the user edited is a conflict, and `--force` deletes it. A seed's record is dropped and its file is left. Union lines and array items stay, because add-only parts cannot know whether the user relies on them.

Dev dependencies are the exception. A retired dependency is reported, not uninstalled ("no longer shipped: knip; remove with `npm uninstall knip`"), because user code may import it and an unused dependency costs little.

Before a manifest exists, the only retirements are the ADR packs' own `retire` stems. This is the same rule `adr sync` and `init render` use today.

### Q6. The answers: a gap the brief did not name

The plan depends on `Answers` (integrations, packs, oxlint rules, husky hooks). Init persists only `adrPacks`. If update re-plans with the full preset, it would add integrations the user deselected and replace `.oxlintrc.json` with every clean-code rule. Because the file is "ours", it would do so silently.

**Decision: the choices are the user's, so they live in `harness.config.json` beside `adrPacks`:** `integrations: IntegrationId[]`, `oxlintRules: CleanCodeRuleId[]`, `huskyHooks: HuskyHook[]`. Verify's config parser ignores unknown keys (verify/src/plan/config.pure.ts reads fields one by one). Editing `integrations` and running update is how a user adds or drops an integration. A dropped integration's parts retire under Q5.

For a repo made before the manifest, update infers the choices. An integration is selected when any part of its full-preset plan exists in the tree. `oxlintRules` is read from `.oxlintrc.json`, and `huskyHooks` from the `.husky/<hook>` files that hold a harness block. Update prints the inferred lists and writes the three keys (json create, never replace).

Rejected: **the answers in the manifest.** The manifest is tool-owned and digests only. Choices the user edits do not belong in it, because one piece of state gets one owner.

### Q7. Seeds: reading the operator's rule

The operator wrote "seeded and user-edited files never overwritten silently (show a diff, refuse without --force)". The design reads this as follows; the operator can overturn it:
- A seed the user has edited (harness.config.json, tsconfig, CLAUDE.md, .nvmrc) is never written. Not even `--force` writes it, because `--force` exists to overrule the tool's own files.
- A seed that is untouched since seeding, while the shipped seed changed, is an **offer**. Update prints its diff and does not write it. `--force` takes it, and nothing of the user's is lost, since the file is still the old seed.
- Offers are not drift. `update` exits 0, and `--check` exits 0 on offers alone, because the seed belongs to the user.
- Missing keys in a seeded JSON file (a new `harness.config.json` key, the Q6 answers) are json parts under create semantics: added, never replaced. The harness-update skill already does this by hand ("add the keys the render has and the project lacks").
- `hancraftedVersion` is a json **tool** part inside the seeded file. Update moves the CI pin to its own version unless the user changed the pin, which is a conflict.

### Q8. Atomicity, crashes and the clean tree

- **All or nothing.** With any conflict and no `--force`, update writes nothing, exits 1, and prints every conflict with its diff. This matches `init` and `adr sync` ("nothing was changed"). Rejected: applying the safe parts and skipping conflicts. That leaves a repo mixing two versions (a new ci.yml calling plan names an old hook lacks). It also makes the manifest describe a state no binary shipped.
- **Clean tree required** for writes, as init requires (guard.pure.ts `assertSafeTree`); `--check` runs on any tree. This makes every write reviewable and revertible with git. It also makes a crash recognisable: a killed run leaves a dirty tree, and the next run refuses until the user resets.
- **Order:** files, then effects, then the manifest last. A failure or signal restores through init's rollback (rollback.impure.ts). A crash after the files but before the manifest converges on the next run, because current equals shipped reads as `none` and the digest is adopted.
- **Downgrade guard:** if `manifest.writer` is newer than the binary (semver), exit 2 ("last updated by hancrafted X; this binary is Y"). Equal versions pass. While the version stays 0.2.0 this guard cannot catch two commits of 0.2.0, which is a known gap.

### Q9. How init changes

1. Init writes `.hancrafted/manifest.json` after apply succeeds, from the same `partsOf(actions)`, `extract` and `digest` code update uses. Init records every part it wrote, including skill trees after install.
2. Init writes `integrations`, `oxlintRules` and `huskyHooks` into the seeded `harness.config.json` (Q6).
3. The archgate integration plans the full desired pack set (Q4). The render report's `Ownership` becomes `{ kind, policy }` (1.1), and the harness-update skill's owner table follows it.
4. `assertCanApply`: when `harness.config.json` or `.hancrafted/manifest.json` exists, the "existing harness" stop says "run `hancrafted update`" in place of "Upgrading an existing harness is not supported yet".
5. Init's own conflict judge (`planConflicts`, conflicts.pure.ts) is the decision table with no base: every differing existing part is `conflict unknown`, and the npm `test` placeholder and `npmPlaceholders` count as known bases. U6c-7 moves init onto `decide` and deletes the judges in the same wave. Two tables for one question would drift.
6. The harness-update skill drops "an older 0.2.x harness" from its scope and points to `hancrafted update`. It stays for brownfield adoption (ESLint, 0.1.x, npm-installed harness).

## 3. Command surface

```
hancrafted update [--check] [--force[=<path>[,<path>...]]] [--keep=<path>[,<path>...]]
```

- `update`: plan, decide, and apply when there is no conflict.
- `--check`: decide and report; write nothing, run nothing, and accept a dirty tree.
- `--force`: also apply the `--force` column of 1.3, for every path or only for the paths named.
- `--keep=<path>`: record a tool part as `kept`. Update skips it from then on and prints one line per run. `--force=<path>` re-attaches it. This gives a user who edits ci.yml on purpose a stable state: exit 0, nothing written.

Output: one line per non-`none` decision (`create`, `replace`, `delete`, `conflict edited|deleted|unknown`, `offer`, `kept`, `effect npm install`, and so on). Conflicts and offers print a unified diff from current to shipped. The summary line reads `update: N change(s), M effect(s), K conflict(s)`, or `update: already at <version>`.

| exit | meaning |
|---|---|
| 0 | in sync, or applied. Offers and kept parts may print. `--check`: nothing to write, no conflict, no effect due |
| 1 | `--check`: any create, replace, delete, conflict or due effect. Apply: conflicts refused, or the tree is dirty; nothing written (init's HarnessStop code) |
| 2 | usage; not an init'd repo (no `harness.config.json`, so it points to `init`); the repo is ahead of the binary |
| 3 | environment: npm, skills or git failed; rolled back |
| 130 / 143 | stopped by SIGINT / SIGTERM; rolled back |

Update is not wired into `verify`. An adopter's gate must not fail because a newer binary exists on one laptop. CI pins `hancraftedVersion`.

## 4. Test plan

Tests are written first and fail against today's tree. Each asserts what a user observes: files on disk, exit code, output lines, and the count of process calls.

| # | test (lane) | fails today because |
|---|---|---|
| T1 | decision table: one row per line of 1.3, `decide` with and without `force` (unit) | no `decide` |
| T2 | init then `update --check` exits 0 with no output lines, in memory ports (unit) | no update; no manifest |
| T3 | simulated older binary: apply a transformed plan (ci.yml text changed, one file added, one file the new plan retires, one script changed, one skill entry changed), commit, then update: the tree equals a fresh render, and the manifest equals init's manifest for that render (unit, memory ports) | no update |
| T4 | second run writes nothing: an fs.write spy shows 0 writes and a proc spy shows 0 effects; `--check` exits 0 (unit) | no update |
| T5 | user edit refused: edit a tool file, then update exits 1, every file is byte-identical, the diff is printed, and the next run refuses the same way (unit) | no update |
| T6 | seed rules: an edited seed is untouched even under `--force`; an untouched changed seed is an offer, exit 0, written only with `--force` (unit) | no update |
| T7 | bootstrap: a git fixture repo with init's commit and then a user commit; the template changes; update replaces the unedited files, refuses the edited one, infers answers, and writes the manifest; without `.git`, every differing tool file is `unknown` (integration, real git, temp dir) | no bootstrap |
| T8 | formatter fixed point: every tool and seed file in a full render is unchanged by `oxfmt` (slow) | no test; a red here is a real template bug |
| T9 | previous binary end to end: a `git worktree` at a pinned pre-U6c ref runs `node <wt>/packages/cli/src/dev.ts init --yes` in a scratch project, with npm, npx and gh stubbed as in U5h; commit; `dist/hancrafted update` exits 0; `git status` lists only expected paths; commit; the second `update` exits 0 with a clean tree; `--check` exits 0 (build lane) | no update |
| T10 | crash: interrupt after the file writes; the tree is restored; rerun converges (unit, fake `onInterrupt`) | no update |

Planted reds. Each plant is a sed on the implementation and must turn the named test red. They go in `.audit/u6c-planted-reds.sh`, the U2e-B pattern.

1. `decide` treats `theirs` as `ours` → T5.
2. A conflict records the current digest (the prototype's bug) → T5, second-run clause.
3. The manifest carries a timestamp or unsorted keys → T4.
4. `--check` calls apply → T2, T4.
5. Safe parts applied despite a conflict → T5.
6. The git base takes the newest commit, not the oldest → T7.
7. CRLF not folded before digest → T1 (a CRLF row).
8. `--force` writes an edited seed → T6.
9. `--force` writes a kept part not named → T1.
10. A retired edited tool file deleted without `--force` → T1, T3.
11. The skills install runs when trees match → T4 (proc spy).
12. The downgrade guard removed → T1 (a writer-newer row) or a command test.
13. The archgate integration back on `adrSync.changes` → T3, since a retired or edited ADR is missed.
14. A template made non-oxfmt-stable (a trailing space in a yml) → T8.

## 5. Units

Each unit lands on its own commit with its gate green. All touch `packages/init`, so they land before U6a, U6b and U6d, per the operator's parallel order.

| unit | change | gate |
|---|---|---|
| U6c-0 subtract | archgate integration plans the full desired set; report `Ownership` → `{kind, policy}`; harness-update skill table follows | `init render` of the dogfood clone is byte-identical before and after (`diff -r`); existing init tests green |
| U6c-1 core | `Part`, `Locator`, `extract`/`inject` per kind, `digest`, `decide`, manifest parse and serialise (pure) | T1; plants 1, 2, 3, 7, 9, 10, 12 |
| U6c-2 init records | init writes the manifest and the three answer keys; guard message points to update | T2 (with a stub update reading the manifest); a plant dropping one part from the manifest turns `--check` red |
| U6c-3 command | `createUpdateCommand`, `CommandName 'update'`, `--check`/`--force`/`--keep`, all-or-nothing, clean tree, rollback, exit codes; file, block, json, line and link parts | T3, T4, T5, T6, T10; plants 4, 5, 8 |
| U6c-4 bootstrap | git base lookup, answers inference | T7; plant 6; then a read-only run on a scratch clone of ~/Developer/refine-dogfood: `--check` exits 0 today, and exits 1 with only `replace` lines after a template change |
| U6c-5 effects | skill parts and trees, npm and skills triggers from state, labels digest | T3 skill rows, T4 proc spy; plant 11 |
| U6c-6 proof | T8 formatter fixed point, T9 previous-binary e2e in the build plan; sketch §1/§2 amended; ARCH ADR for the manifest schema and the three policies (a one-way door for adopters) | T8, T9; plants 13, 14 |
| U6c-7 migrate | init's `planConflicts` becomes `decide` with no base; delete the judges in conflicts.pure.ts | init-safety and conflicts tests pass unchanged in what they assert; conflicts.pure.ts judges gone |

Requirement handed to U6a: write the grader kit as tool-owned files. Then U6a, U6b and U6d reach the dogfood repo through `hancrafted update`, and T9's pinned ref advances to the last commit each one landed.

## 6. Items for the operator

- Accept or overturn the seed reading in Q7 (offers do not fail, and `--force` never writes an edited seed).
- Accept the sketch amendments in Q3 (a kernel `CommandName`, two factories in init), or choose `hancrafted init update` and avoid the kernel change.
- An ARCH ADR for the manifest format and policies. Once adopters hold manifests, schema 1 has to be readable forever.
- Side finding, cause not traced: the dogfood init commit (5526a96) has no `docs/drive/` files, although init plans drive setup with those writes (skills.pure.ts `DRIVE_SETUP_WRITES`). U6e should log it as a friction.
- Side finding: `adr sync` replaces an edited pack ADR without refusal today. Update does not inherit this (Q4), and `adr sync` keeps its meaning.
