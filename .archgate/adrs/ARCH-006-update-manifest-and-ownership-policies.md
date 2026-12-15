---
type: adr
id: ARCH-006
title: 'The Update Manifest and the Three Ownership Policies'
domain: architecture
rules: true
files: ['packages/init/src/update/**/*.ts']
paths: ['packages/init/src/update/**']
description: 'hancrafted update reads one committed record of hashes, .hancrafted/manifest.json, and one decision table over three ownership policies; a manifest an older binary wrote stays readable by every newer binary.'
---

# The Update Manifest and the Three Ownership Policies

Status: proposed; the operator accepts it before the manifest reaches an adopter.

## Context

`hancrafted update` brings a project that `init` made up to the current binary. The binary ships only its own templates, so it cannot tell an older template from a user edit by looking at the file. It needs a record of what the tool last wrote and one rule for what it may do with each piece of a repo. Once an adopter commits that record, every later binary has to read it: the format is a one-way door.

Options for the record:

1. **Render the older version at update time.** The binary embeds one template set, and a version cannot name one.
2. **A table of every shipped digest in the binary.** Templates depend on answers and facts, so it is combinatorial.
3. **Git history as the only record.** After the first update, update's own output would read as an edit.
4. **A committed manifest of hashes, with a git fallback for repos made before it.** Chosen.

Init's conflict judge and update's decision answer one question, so there is one table. This ADR states the behaviour as built; `.audit/u6c-update-design.md` is the original design, which the U6c rows of the audit log amend.

## Decision

### 1. The manifest (📜 Rule: `manifest-schema-matches-adr`)

1. `.hancrafted/manifest.json` MUST be committed and owned by the tool. It MUST hold hashes only, never content.
2. The schema number is `1`.
3. The top-level fields MUST be exactly: `schema`, `writer`, `parts`, `labels`. `writer` is the `HANCRAFTED_VERSION` of the binary that last wrote the file. `labels` is optional.
4. A part record's fields MUST be exactly: `policy`, `digest`, `comment`. `comment` (`html` or `hash`) exists only on a block part, so a retired block can be rebuilt with its comment style.
5. The recorded policies MUST be exactly: `tool`, `seed`, `union`, `kept`. A `kept` record carries no digest: the user took that tool part over with `--keep`.
6. A `digest` MUST be `sha256:` and 64 lowercase hex characters of the part's canonical text, with CRLF folded to LF. A part key MUST be `<kind>:<path><selector>` with `%`, `#` and `=` percent-escaped, and the kind MUST be one of `file`, `block`, `json`, `jsonItem`, `line`, `link`, `skill`.
7. The file MUST be byte-stable: keys sorted by code unit, two-space indent, one final newline, no timestamp.
8. `labels` is the digest of the shipped tracker label set once `gh` created the labels, and `{ "pending": <digest> }` until then. Pending keeps `--check` at exit 0 with a warning; every `update` retries `gh` and writes the manifest only when the record changes.
9. The manifest records only text the tool wrote, or current text equal to the shipped text. A refused conflict, a kept seed and an offer keep their old digest, so a user edit never reads as the tool's.
10. Installed skill folders are not recorded. A folder is checked against the `computedHash` of its `skills-lock.json` entry, hashed the way `skills@1.9.1` hashes it.

### 2. The policies and the decision table (📜 Rule: `decide-vocabulary-matches-adr`)

1. The policies MUST be exactly: `tool`, `seed`, `union`.
   - `tool`: replaced when the current text is what the tool last wrote; refused when the user changed it.
   - `seed`: created when absent; the user's from then on.
   - `union`: add-only; an entry never recorded is added, none is replaced or removed.
2. The decisions MUST be exactly: `none`, `create`, `replace`, `delete`, `conflict`, `offer`, `leave`. A `conflict` carries one reason: `edited`, `deleted` or `unknown`.
3. Provenance is read from the manifest: `ours` (current digest equals the recorded one), `theirs` (it differs), `unknown` (no record), `absent` (no current text). `decide` is pure and total, and `--force` is `off`, `all` or `named`:

   | shipped vs current | policy | provenance | decision | with `--force` |
   | --- | --- | --- | --- | --- |
   | equal | any | any | none, and the digest is adopted | none |
   | differs, current missing | tool | no record | create | create |
   | differs, current missing | tool | recorded | conflict `deleted` | create |
   | differs, current missing | seed | no record | create | create |
   | differs, current missing | seed | recorded | leave | leave |
   | differs | tool | ours | replace | replace |
   | differs | tool | theirs | conflict `edited` | replace |
   | differs | tool | unknown | conflict `unknown` | replace |
   | differs | seed | ours | offer | replace |
   | differs | seed | theirs or unknown | leave | leave |
   | differs | kept | any | leave | leave; `named` re-attaches it |
   | retired, current missing | tool | any | none | none |
   | retired | tool | ours | delete | delete |
   | retired | tool | theirs or unknown | conflict `edited` or `unknown` | delete |
   | retired | seed or union | any | leave, and the record is dropped | same |
   | differs, current missing | union | no record | create | create |
   | differs, current missing | union | recorded | leave (`kept removed`) | `named` creates |

4. A seed the user edited MUST never be written, not even under `--force`. A new template key in an edited seed shows in the diff only. The three setup-choice keys in `harness.config.json` (`integrations`, `oxlintRules`, `huskyHooks`) are the one add-only exception.
5. A bare `--force` MUST NOT re-add a removed union entry, take a modified skill folder or re-attach a kept part; `--force=<path>` does.
6. A per-skill markdown config (`skills/<name>/markdown-harness.config.yaml`) is never a part: update does not own it.

### 3. The bootstrap rule

1. A repo with no manifest takes its base from git: the part's text in the first commit that holds `harness.config.json`, the init commit. It MUST NOT be the oldest commit that holds the part, because a file added by hand after init would then read as the tool's and be replaced.
2. A part absent from the init commit has no base: `unknown`, so a differing tool part conflicts.
3. A repo outside git, or with no such commit, has no base for any part.
4. Union entries are read from the init commit too, so an entry present there and absent now counts as removed.
5. The saved setup choices are inferred when `harness.config.json` lacks them, and written back add-only.
6. The first update records the manifest. Accepted risk: a user edit made before the first commit reads as the tool's once.

### 4. Apply and exit codes

1. Update MUST apply all or nothing: with any conflict and no `--force`, nothing is written. A write needs a clean tree; `--check` and a run with nothing to write take any tree.
2. Order: files, effects (`npm install`, the skills install, labels, pruning retired skill folders), then the manifest, inside init's checkpoint and rollback. State drives the effects, never "this run wrote something", so a crash converges on the next run.
3. Exit codes:

   | exit | meaning |
   | --- | --- |
   | 0 | in sync or applied; offers, kept parts and a pending labels warning may print |
   | 1 | `--check` found a create, replace, delete, conflict or due effect; or a write run refused a conflict or a dirty tree |
   | 2 | usage; not an init'd repo; the manifest was written by a newer binary |
   | 3 | environment failure (npm, skills, git); rolled back |
   | 130, 143 | stopped by SIGINT or SIGTERM; rolled back |

### 5. The compatibility promise (📜 Rule: `manifest-compat-fixtures`)

1. Every binary MUST read every manifest an older binary wrote. A frozen fixture of each shape ever written lives in `packages/init/src/update/manifest-compat.test.ts` and MUST keep parsing.
2. A binary MUST refuse a manifest whose `writer` is newer than itself with exit 2 and a message naming both versions, before any other check. An unknown field or schema is refused, never misread.
3. An additive field MUST be optional and added to §1 and the parser together; an older binary refuses it as an unknown field.
4. A change schema 1 cannot express MUST raise the schema number: the newer binary reads every older schema and rewrites the file in schema N on its next write; an older binary refuses schema N. A migration is a function from the older shape with a fixture for it.
5. A manifest field MUST NOT be removed or renamed within a schema.

## Do's and Don'ts

### Do's

1. **DO** record a digest only for text the tool wrote or text equal to the shipped text. (Decision 1)
2. **DO** change the lists in §1 and `manifest.pure.ts` in one commit. (Decision 1, 📜 Rule: `manifest-schema-matches-adr`)
3. **DO** change the lists in §2 and the update types in one commit. (Decision 2, 📜 Rule: `decide-vocabulary-matches-adr`)
4. **DO** freeze a fixture for every manifest shape a release writes. (Decision 5, 📜 Rule: `manifest-compat-fixtures`)
5. **DO** keep the manifest byte-stable. (Decision 1)
6. **DO** read the base from the init commit for a repo with no manifest. (Decision 3)

### Don'ts

1. **DON'T** put content, a timestamp or an absolute path in the manifest. (Decision 1)
2. **DON'T** write an edited seed, under `--force` either. (Decision 2)
3. **DON'T** re-add a removed union entry without `--force=<path>`. (Decision 2)
4. **DON'T** record the digest of a refused conflict. (Decision 1)
5. **DON'T** remove or rename a manifest field inside a schema. (Decision 5)

## Consequences

**Positive:**

1. **One table:** update, and init once it moves onto `decide`, answer "may the tool write this" the same way.
2. **A second run writes nothing:** the manifest is byte-stable and effects follow state.
3. **User edits survive:** a refusal needs no flag, and a force is explicit.
4. **Old repos adopt:** a repo with no manifest bootstraps from git.

**Negative:**

1. **A one-way door:** schema 1 stays readable while an adopter holds one.
2. **A conflict blocks the run:** a deliberate edit needs `--keep`.
3. **The bootstrap trusts the init commit.**
4. **Offline labels:** a repo with no GitHub remote makes one failing `gh` call per update.

**Risks:**

1. **A schema change ships without a migration.** **Mitigation:** the compat fixtures fail the unit lane.
2. **The ADR and the code drift.** **Mitigation:** the rules compare the ADR's lists with the parser and the decide types.
3. **A user edit before the first commit is replaced once.** **Mitigation:** update prints every replaced path on a clean tree, so `git diff` reverts it.

## Compliance and Enforcement

1. **Rule** `manifest-schema-matches-adr` (archgate, error): the schema number, fields and recorded policies of the parser against §1.
2. **Rule** `decide-vocabulary-matches-adr` (archgate, error): `part.types.ts` and `decide.types.ts` against §2.
3. **Rule** `manifest-compat-fixtures` (archgate, error): the compat test holds a fixture for the schema number.
4. **Tests:** `decide.test.ts` (a row per table line), `second-run.test.ts`, `update-command.test.ts`; the build plan runs `update-previous-binary` and `template-fixed-point`.
5. **Review:** every change to `.hancrafted/manifest.json`'s shape, and the table.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-001 One Binary, One Command Contract](./ARCH-001-one-binary-one-command-contract.md)
- [ARCH-002 Ports in Kernel, Adapters in Host](./ARCH-002-ports-in-kernel-adapters-in-host.md)
- [ARCH-003 Workspace Package Graph](./ARCH-003-workspace-package-graph.md)
- [HCODE-006 Escalated Tech Debt](./HCODE-006-escalated-tech-debt.md)
- [Architecture sketch §1 and §2](../../docs/architecture/sketch.md)
