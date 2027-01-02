<div align="center">

<!-- HERO ART SLOT — `.github/assets/hero.svg`, 880px wide.
     Suggested subject: one frontmatter block with `stale_after` picked out, and an agent
     opening it three months later. When it lands, put the <img> here and keep the H1 as
     the image's alt text. -->

# markdown-harness

**Governance for a markdown knowledge base that agents help maintain** — so you can rely on
documents you did not write, cannot re-read, and have not checked in months.

<p>
  <a href="https://www.npmjs.com/package/@hancrafted/markdown-harness"><img src="https://img.shields.io/npm/v/%40hancrafted%2Fmarkdown-harness?label=npm&color=1f6feb&labelColor=0d1117" alt="npm"></a>
  <a href="https://github.com/hancrafted/markdown-harness/actions/workflows/ci.yml"><img src="https://github.com/hancrafted/markdown-harness/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI"></a>
  <a href="#1-install"><img src="https://img.shields.io/badge/node-24.16%2B%20%7C%2026.1%2B-1f6feb?labelColor=0d1117" alt="Node"></a>
  <a href="#roadmap"><img src="https://img.shields.io/badge/status-pre--1.0-9e6a03?labelColor=0d1117" alt="Pre-1.0"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-1f6feb?labelColor=0d1117" alt="MIT"></a>
</p>

<p>
  <b><a href="#quick-start">Quick start</a></b> ·
  <a href="#what-it-does-today">Features</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#the-freshness-hook">Freshness hook</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="#why-not-an-existing-tool">Why not an existing tool</a> ·
  <a href="#words-used-here">Glossary</a>
</p>

</div>

---

> **A document can tell you how much of itself to believe.**
>
> That is the whole product. Everything else is the machinery that keeps such a statement true.

Full trust in a corpus like that is not achievable, and this does not claim it. What is available is
narrower and enough. One config declares what each path must carry. Every governed document states
its own provenance, verification and expiry **in the file** — so a reader that has never heard of
this tool still sees them. And `mh check` turns all of it into an exit code your gate already
understands.

<!-- DEMO GIF SLOT — `.github/assets/demo.gif`, ~820px wide.
     Suggested take: `mh check` going red on a corpus, the frontmatter fix, then green.
     Caption underneath: the rule's own `intent` sentence appearing in the violation. -->

## Quick start

Five steps, about a minute.

### 1. Install

```bash
npm install --save-dev @hancrafted/markdown-harness
```

Two names for one command: `markdown-harness` to read in a script, `mh` to type in a session. The
scope is the registry coordinate only — the commands, the config filename and the product keep the
bare name.

<details>
<summary>Node <code>&gt;=24.16.0 &lt;25 || &gt;=26.1.0</code> — why the range is narrow rather than tidy</summary>

The range was measured when path matching still delegated to the platform's glob matcher, whose
segment-aware behaviour moved by patch rather than by major line. Selectors are two axes of literal
tokens now and nothing reaches that matcher, so the range is narrower than the code requires — it is
held unchanged until widening it is reviewed on its own. Outside it the command refuses and names
the range.

</details>

### 2. Get a config

Nothing generates one for you, and only [`mh index`](#index-files) writes to your tree. Either write
`hancrafted.config.yaml` at the repo root by hand — [the shape is below](#how-it-works) — or
install the skill and let your Agent harness write it with you:

```bash
npx skills add hancrafted/markdown-harness
```

Then ask for `markdown-harness` in a session. It probes the repo, says where you stand in one line,
and offers numbered options: set it up, watch it work on throwaway files first, or author the first
rule.

Every setting of the command is in the section `markdown` of that file. A config with a mistake exits 2: stdout holds
the JSON answer with a code and the key for each fault, and stderr one line for each, such as
`hancrafted.config.yaml:7: markdown.frontmatter.rules[0].folders "docs" must end with a slash: docs/`.

### 3. Ask what a rule expects, before the file exists

```bash
mh query docs/research/new.md
```

This doubles as the authoring loop. A malformed config comes back with a fault code and its location
inside the file; a sound one comes back with the rule that governs the path.

### 4. Check the corpus

```bash
mh check
```

Exit **0** clean, exit **1** the corpus is wrong. Without path arguments, a path no rule matches is
invisible — a correct answer, not an error — so a fresh install reports nothing on a corpus it has
never seen. To check what you wrote, use `mh check docs/research/new.md` or
`mh check docs/research/`; [scoped checks](#scoped-checks) report explicit ungoverned inputs too.

### 5. Put it in your gate

```json
{ "scripts": { "verify": "... && mh check" } }
```

That is the whole adoption path. A green build starts meaning something.

<details>
<summary><b>Optional — wire the freshness hook on Claude Code</b></summary>

Install the skill as in step 2, then follow the `Wire the freshness hook on its own, on Claude Code`
row of its `SKILL.md`. After that, any file an agent reads that is past its `stale_after` comes back
with your own sentence attached. See [the freshness hook](#the-freshness-hook) for what it does and
what it deliberately stays quiet about.

</details>

### Check every folder against its own config

```bash
mh check --each skills
```

Runs `check` (or `audit`) once for every immediate subfolder of `skills/` that holds its own
`hancrafted.config.yaml`, with that folder as the root and that file as the config, so a rule set
that ships inside a folder governs it wherever it is copied. One JSON document answers, `command: "each"`:
`runs` holds each folder's own response, `ungoverned` lists subfolders with no config. A folder whose
config governs no file fails and prints one stderr line naming it, and a `<dir>` that does not exist exits 2. A subfolder
with only an old config file, or with a config that is broken or cannot be read, exits 2, and stderr holds one line for each fault. Only `check` and `audit` accept
the flag, and it cannot be combined with `--root` or `--config`. The scope and its limits are recorded in
[design-ADR 0012](docs/decision-records/0012-each-envelope-and-folder-config.md).

## What it does today

Five commands, and a `--help` that is the only one not answering in JSON.

| command                                | answers                                                           |
| -------------------------------------- | ----------------------------------------------------------------- |
| `mh check`                             | violations, counts, and missing or stale indexes. The default     |
| `mh check <path> [<path> ...]`         | only governed files at or under the paths, plus ungoverned inputs |
| `mh query <path>`                      | what the config asks of a path, before the file exists            |
| `mh query --batch <path> [<path> ...]` | ordered answers in a batch envelope                               |
| `mh query --intents <path>`            | only the Steering content: every node that carries an `intent`    |
| `mh audit`                             | how every rule fared, so a rule that governs nothing is visible   |
| `mh assess <path>`                     | what one file is worth believing, at one instant                  |
| `mh index`                             | writes the document lists of the folders `markdown.indexes` names |
| `mh --help`                            | the commands, the flag defaults and the exit-code contract        |

The exit codes are the contract: **0** nothing wrong, **1** the corpus is wrong — only
`check` and a refusing `index` ever exit this — and **2** it could not report at all, which is either a usage error on stderr or a
rejected config on stdout, with one line for each fault on stderr.

Put a Module, `frontmatter` or `body-structure`, in front of a command to run that Module alone — `mh body-structure check`,
`mh frontmatter assess docs/x.md`. Without one, every Module that implements the command runs. `mh index` takes no Module. Every
response names the Modules that ran in a top-level `modules` list, so a clean run scoped to one
Module is never read as a clean full run, and a scoped `check` exits 1 only for that Module's
findings and [looks at no index](#checking-the-indexes). Naming a Module that does not implement
the command exits 2 and names the ones that do.

And around them:

- **One config, ordered rules, first match wins, nothing merges.** For any file the first matching
  rule is the complete set of constraints.
- **Governance is opt-in by path.** A file no rule names is never counted; a scoped check lists
  an explicit input that reaches no governed file as ungoverned.
- **Every rule states its `intent` in your words**, and that sentence travels with any violation it
  reports — so a failure says why the rule exists, not just which check fired.
- **The check path is hermetic.** No network, no model, no external service, no git call, no clock.
  The same tree in gives the same result out.
- **The contract is the portable artifact.** The config language, the report format and the
  conformance corpus are the specification; the TypeScript is one implementation of it.
- **OKF v0.2 is vendored and pinned** at [`docs/okf/`](docs/okf/), byte for byte.
- **A skill for your Agent harness** — [`npx skills add hancrafted/markdown-harness`](#2-get-a-config)
  — carrying five workflows: set up, demo on throwaway files, author or debug a rule, wire the
  gate, wire the hook.
- **A Claude Code freshness hook**, and an activity log that proves it ran.

### Scoped checks

```text
mh [<module>] check [<path> ...] [--root <dir>] [--config <file>]
```

Paths may be files or directories, and several can be checked in one call:

```bash
mh check docs/research/new.md
mh check docs/research/
mh check docs/research/new.md docs/decisions/
mh frontmatter check docs/research/new.md
mh check skills/research/ --root skills --config configs/skills.yaml
mh frontmatter check skills/research/SKILL.md --root skills --config configs/skills.yaml
```

Path arguments resolve from the current working directory, like `--config`, not from the config's
directory or from `--root`. The corpus root defaults to the current working directory; `--root`
selects a different corpus root and needs `--config`, so that the call says which config applies. In the last example, run from the repo root, the input is
`skills/research/SKILL.md`, the corpus root is `skills`, and the config is `configs/skills.yaml`.
`mh assess` is the exception: it takes its path below `--root`, so `mh assess a.md --root docs --config <file>` judges
`docs/a.md`. Module and path filters compose: `mh frontmatter check <path>` reports only that Module's findings
within the requested paths.

Scoping narrows the report, not evaluation. The config loads and validates once, the full corpus is
walked, and Rules run as in a full check. A governed file's scoped verdict equals its verdict in a
full run with the same config, root and Module selection. This is not a faster partial-corpus check.

The response echoes the paths exactly as given, in input order. Its file results and summary counts
cover only governed files at or under those paths: governed files, invalid files and total
violations are all scoped. Duplicate or overlapping inputs never count a governed file twice.

Each explicit input that reaches no governed file is listed as **ungoverned**, in input order.
That includes an existing ungoverned file and a directory with no governed file beneath it, under
the selected Modules. These inputs are not passes, do not contribute to summary counts, and do not
change the exit code.

- **Exit 1**: at least one in-scope governed file has a violation in a selected Module, or an in-scope
  [index](#checking-the-indexes) is missing, stale or refused. Violations elsewhere in the corpus do
  not affect a scoped check's exit status.
- **Exit 0**: no in-scope governed file has a violation and no in-scope index has a finding,
  including when every input is ungoverned.
  Read the ungoverned list before treating this as evidence that your files passed.
- **Exit 2, usage error**: an input does not exist or lies outside the corpus root. Stderr contains
  the synopsis and one line naming the path; stdout is empty.
- **Exit 2, rejected config**: the response is `CONFIG_REJECTED`, whether or not paths were supplied.
  Nothing is reported per path.

Without paths, `mh check` retains its full-corpus report, counts, exit status and response envelope
byte for byte; it does not echo paths. Path scoping applies to `check` only; `assess` and `audit`
retain their own behaviour.

### Index files

`mh index` writes the list of documents into the `index.md` of every folder that the config names. The
text comes from the frontmatter of the documents, so nobody maintains the list by hand.

```yaml
markdown:
  indexes:
    descriptionFile: index.md # optional, this is the default
    folders: # each folder once, with a trailing slash; `./` is the repo root
      docs/:
      docs/decision-records/:
        entryFields: [type, status]
```

```markdown
<!-- indexes:start -->

- [Decision records](decision-records/index.md) - Why it was decided.
- [Overview](overview.md)

<!-- indexes:end -->
```

- **What is listed**: the governed documents directly in the folder, and the named folders directly below
  it, ordered by name. A folder that the config does not name appears nowhere.
- **What an entry says**: the `title`, else the `name`, else the file name; then the `description`; then the
  folder's `entryFields` as `(type: adr, status: accepted)`. All of it is copied word for word, except the line
  break that ends a YAML block scalar. A folder's own
  title and description are read from the file that `descriptionFile` names.
- **What changes**: only the lines between the two markers. A missing `index.md` is created with both
  markers. An existing one without them is refused.
- **Exit 1**: nothing was written. The answer lists each cause under `refused` as `{ path, refusal, field? }`,
  where `refusal` is a code such as `INDEXES__MARKERS_MISSING`, and stderr says each one in a sentence. Causes
  are missing or broken markers, a text that would break the list, a value that is not text, a symlink, a name
  that differs only in case, a file that is not UTF-8 or whose frontmatter cannot be read, a file that changed
  since it was read, and a named folder that does not exist. If the file system fails between two files,
  `written` names the files that were written.
- **Exit 2**: the config is rejected. This includes a config with no section `markdown.indexes`, and a named folder that
  the corpus skips: a dot folder or `node_modules`.

#### Checking the indexes

With the section `markdown.indexes`, `mh check` compares each named folder's `index.md` with what `mh index` would write
now. It never writes, not even a temporary file. A folder with a finding makes it exit 1:

```json
{
  "summary": {
    "governedFiles": 2,
    "invalidFiles": 0,
    "totalViolations": 0,
    "checkedIndexes": 4,
    "invalidIndexes": 3
  },
  "files": [],
  "indexes": [
    {
      "folder": "gone/",
      "state": "refused",
      "refused": [{ "path": "gone", "refusal": "INDEXES__FOLDER_MISSING" }]
    },
    { "folder": "new/", "state": "missing" },
    { "folder": "old/", "state": "stale" }
  ],
  "uncheckedIndexes": []
}
```

- **`state`**: `missing` means that there is no `index.md`. `stale` means that its list differs from what
  `mh index` would write. `refused` means that the index cannot be built; `refused` lists the causes with the codes
  of `mh index`. The other folders are still checked. Text outside the markers is never compared.
- **How to fix it**: run `mh index`. stderr says each finding in a sentence and ends with the exact command,
  including `--root` and `--config`. Fix the `refused` causes first, because `mh index` writes nothing until then.
- **Counts**: `checkedIndexes` and `invalidIndexes` count folders. The other three counts stay about files.
- **`uncheckedIndexes`**: the named folders whose index this run did not look at. Read it before you treat a
  scoped exit 0 as proof that every index is current.
- **With paths**: an index is checked when a path reaches a file that it reads: its `index.md`, a governed
  document directly in the folder, or the description file of a named folder directly below it. So
  `mh check docs/new.md` checks the index of `docs/`, and leaves the folders beside it unchecked.
- **With one Module**: no index is checked, because a list holds the documents that any Module governs.
- **With `--each`**: each folder's own config names its indexes, and they are checked in that folder's run.

Without the section `markdown.indexes`, the answer has none of these keys.

## How it works

**One config declares what each path must carry.** Rules are an ordered list; for any file the first
match is the complete set of constraints. A file no rule names is ungoverned: it is absent from
full-corpus checks, while scoped checks identify explicit inputs that reach no governed file.

```yaml
# hancrafted.config.yaml
markdown:
  frontmatter:
    rules:
      - ruleId: research
        folders: [docs/research/]
        intent: Research is indexed, and an index entry copies the description
        fields:
          type: { presence: required, allowed: [{ value: research }] }
          description: { presence: required, maxLength: 200 }
          sources: { minItems: 1 }
```

**The steering query answers "what governs this path?" before the file exists.** That is the feature a
linter cannot offer, and the reason this is a command rather than a lint rule: an agent about to write
`docs/research/new.md` can ask what is expected of it first. `git check-attr` has worked this way for
years; this applies the same idea to a knowledge base.

For a batch-shaped response, run `mh query --batch docs/research/new.md docs/research/other.md`.
This form accepts **one or more paths**; zero paths is a usage error. `--batch` is query-only and
may appear once wherever flags are accepted. Module scope and `--config` work as with an ordinary
query; `--root` is refused. The invocation loads and validates the config once; requested documents
need not exist and are not opened or written.

The JSON envelope has `command`, `batch: true`, `modules`, `paths`, `config`, and `result`, in
that order. `paths[n]` echoes each supplied spelling; `result.results[n]` is its ordinary query
result with its normalized `path`. Order and duplicate occurrences are retained, including inputs
that normalize alike. A rejected config occupies `result` directly as the existing
`CONFIG_REJECTED` object, with no `results` array. Success exits 0 on stdout; rejected configs exit 2
on stdout, and usage errors exit 2 on stderr. Ordinary `mh query <path>` keeps its single-path
envelope and behavior.

For only the Steering content, run `mh query --intents docs/research/new.md`, or combine it with
`--batch`: `mh query --batch --intents docs/research/new.md docs/research/other.md`. The answer is
the same JSON envelope with `intents: true` after `command` (and after `batch: true`). Per Module,
in the full answer's order, it keeps `module`, `rule.ruleId`, `rule.intent` and every requirement
node that carries an `intent`: a frontmatter field with its name and `presence`, an `allowed`
value with its value, a heading entry with its `level`, its `pattern` or `allowed` titles and its
`presence`. Every other requirement key and every node without an intent is dropped. Invisible
paths and `CONFIG_REJECTED` answer as without `--intents`. `--intents` is query-only and may
appear once; `mh <module> query --intents <path>` scopes it to one Module.

**The signal lives in the file, not in our report.** A governed document carries its own trust state:

```markdown
---
type: research
description: Why the config language does not constrain key order.
generated: { by: human:han, at: 2026-08-26T09:00:00Z }
verified: { by: human:han, at: 2026-08-26T09:00:00Z }
stale_after: 2026-11-24T00:00:00Z
sources:
  - id: yaml-spec
    resource: https://yaml.org/spec/1.2.2/
---
```

An agent that opens this in December sees that `stale_after` has passed — **without running
markdown-harness, and whatever the body claims about itself.** Keeping those fields present and true
is the job; being in the read path is not.

**`assess` amplifies that signal at run time; it is never the only way to reach it.** It reads one
file, compares its `stale_after` to an instant you supply, and answers with your own sentence:

```bash
mh assess docs/research/yaml.md --now 2026-12-01T00:00:00Z
```

```json
{
  "command": "assess",
  "path": "docs/research/yaml.md",
  "now": "2026-12-01T00:00:00Z",
  "config": "hancrafted.config.yaml",
  "result": {
    "modules": [
      {
        "module": "frontmatter",
        "agentAction": "REVIEW",
        "instruction": "Re-verify by web research before quoting this.",
        "state": "stale",
        "source": "rule",
        "evidence": { "field": "stale_after", "value": "2026-11-24T00:00:00Z" },
        "rule": { "ruleId": "research", "intent": "Research is indexed, so it names its sources." }
      }
    ]
  }
}
```

Each Module's `agentAction` is one of `REVIEW`, `PROCEED` or `FIX_FILE`, and it is derivable from
that Module's `state` on purpose — five Module states onto three actions is a mapping worth doing
for the reader rather than by them. Multiple Modules keep separate blocks and separate Operator
instructions; when none governs the path, the whole-config result is `state: "ungoverned"` with
`agentAction: "PROCEED"`.
The instant is the whole of why this stays trustworthy: `--now` is echoed back, so the comparison can
be repeated by hand, and `check` is left clock-free so a corpus cannot go red overnight on a tree
nobody touched. Configure the sentence beside the rules:

```yaml
markdown:
  frontmatter:
    staleInstruction: This file is past its freshness date. Tell the user and offer to re-verify it.
    rules:
      - ruleId: research
        folders: [docs/research/]
        intent: Research is indexed, so it names its sources.
        staleInstruction: Re-verify by web research before quoting this.
        fields:
          stale_after: { presence: required, format: datetime }
```

A rule's sentence replaces the module-wide one, and `staleInstruction: ''` on a rule declines it. A sentence with no `stale_after: { presence: required }` beside it is a config error —
a sentence that could never be printed is worth telling you about.

## The freshness hook

**Something has to ask, and on Claude Code a hook can ask for you.** It runs `assess` after every
file the agent reads and hands your sentence back when that file is past its date.

<!-- HOOK GIF SLOT — `.github/assets/hook.gif`, ~820px wide.
     Suggested take: a fresh Claude Code session asked to summarise a stale document, with the
     freshness sentence arriving unasked. This is the product surface — worth the best asset. -->

It ships with the skill rather than in this package, because a host-shaped asset inside a portable
artefact works against the floor this tool stands on — and because hooks change far more often than
built output. Install it with the skill, then follow the
`Wire the freshness hook on its own, on Claude Code` row of its `SKILL.md`.

It speaks on one state only. `PROCEED` is silence by contract, and `FIX_FILE` is a repair
`mh check` already reports once in the gate — a governance tool that talks on every read of every
governed file gets switched off.

Which leaves a problem worth naming: a hook that ran and had nothing to say is indistinguishable
from one that never fired. So it records **every** invocation — the silent ones included — to
`docs/markdown-harness/activity.csv`. A `fresh` row is the proof that it ran and chose to stay quiet.

## The problem

A knowledge base maintained by agents degrades along a predictable path:

- **Volume outruns review.** Documents accumulate faster than anyone reads them.
- **Confidence outlives correctness.** A document says "decided" long after the decision moved. Prose
  carries no expiry, so age is invisible at the moment of reading.
- **Governance drifts while checks stay green.** This is the one that ends it — once a standard can be
  quietly relaxed, a passing check stops being evidence, and you stop believing any of it.

The corpus then gets abandoned rather than repaired, because nothing distinguishes the parts that were
still good.

## Roadmap

Pre-1.0. Shapes may still change, and what follows is honest about what is not here.

**Shipped**

| what exists                                         | and what it means                                      |
| --------------------------------------------------- | ------------------------------------------------------ |
| `check`, `query`, `audit`, `assess`, Module scoping | The reading commands and the exit-code contract        |
| `index`                                             | [Index files](#index-files) written from frontmatter   |
| The config contract and the Conformance suite       | The portable specification, not just an implementation |
| The pinned OKF revision                             | Vendored byte-identical at [`docs/okf/`](docs/okf/)    |
| The skill, the gate wiring and the Claude Code hook | Including the activity log that proves the hook ran    |
| Product documents and decision records              | [`docs/index.md`](docs/index.md)                       |

**On the horizon** — from [why the markdown command exists](docs/product/why-the-markdown-command-exists.md). Anything here can move.

| idea                                   | what it would give you                                                                                                                       |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **The OKF Preset**                     | OKF v0.2 as an ordinary shipped config you can adopt, amend or delete                                                                        |
| **A second Module: folders and files** | Governance over names and structure, not only frontmatter ([#63](https://github.com/hancrafted/markdown-harness/issues/63))                  |
| **The Contributor path**               | Governance felt through your own Agent harness, without ever opening the config                                                              |
| **A config-authoring web app**         | The one deliberate exception to "no UI" — it configures, it never runs your corpus                                                           |
| **An importable library surface**      | The core as a module, for tools that are not a CLI                                                                                           |
| **This repo governed by itself**       | The vision's proof obligation: govern your own corpus, or have no standing ([#57](https://github.com/hancrafted/markdown-harness/issues/57)) |

**Not on the roadmap, by design.** Each of these is a boundary, and moving one is a vision change
rather than a feature request. The right-hand column is what the product does instead.

| it will not                             | it does this instead                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------- |
| Run a model or hold an API key          | Delegates judgment to your Agent harness, on your own auth and bill                   |
| Run as a service or phone home          | Runs on your machine, against files you can read                                      |
| Index into a vector store               | Treats the markdown tree as the corpus; retrieval belongs to the Agent harness        |
| Sit on the consumption path             | Puts the signal in the file, so a reader needs nothing installed                      |
| Rewrite your prose                      | Supplies the metadata, structure and steering that make someone else's rewrite better |
| Be an Agent harness, a chat UI or a TUI | Treats the Agent harness as the interface                                             |

## Why not an existing tool

The tools surveyed before this one (kept in git history) split cleanly, and neither half does this
job. Path-attached **schemas** have a field vocabulary but no way to compose across paths;
path-attached **settings** compose across paths but only set defaults and cannot assert anything.

| tool                               | why it does not fit                                                                                                                                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `remark-lint-frontmatter-schema`   | Closest existing tool. Maps schemas to globs with last-match-wins and no composition, so rules are silently dropped; AJV's raw errors mean a schema's own `description` never reaches the diagnostic |
| JSON Schema + AJV directly         | Subtractive by construction — Core §10.2 makes a sibling subschema unable to relax what another requires                                                                                             |
| markdownlint                       | Does not validate frontmatter: the block is stripped before parsing and handed to rules as an opaque string list                                                                                     |
| Obsidian Linter                    | A formatter, not a linter — rules are `string → string` with no violation type, and no path scoping                                                                                                  |
| Astro content collections          | Code as config, scoped to a collection name rather than a path; unknown keys are silently stripped                                                                                                   |
| Hugo `cascade` / Jekyll `defaults` | Default-setters, not constraint systems — neither can express a single negative assertion                                                                                                            |

This belongs to the **path-attached settings** family, not the schema family. If you read
"frontmatter schema" and pictured JSON Schema per directory, that is the wrong picture.

## Built on OKF

The frontmatter vocabulary is [Google's Open Knowledge Format](https://github.com/GoogleCloudPlatform/open-knowledge-format),
chosen because v0.2 already makes provenance, trust, freshness and lifecycle first-class fields — which
is exactly what a trust signal needs, and not something worth inventing.

Two things to be clear about. OKF ships as a **Preset**: an ordinary config file with no privileged
status, which you can adopt, amend or ignore, and deleting it changes only which rules run. And OKF is
**pinned to a vendored revision** at [`docs/okf/`](docs/okf/), because upstream changes normative
content in place under a fixed version label and publishes no tags or releases — so the copy is the
pin. The product outlives any spec it carries.

## Words used here

| word              | meaning                                                                           |
| ----------------- | --------------------------------------------------------------------------------- |
| **Agent harness** | The agentic CLI you already run — Claude Code, Codex, Antigravity                 |
| **Operator**      | Whoever writes the config. The only role that opens it                            |
| **Contributor**   | Whoever writes documents and never sees the config                                |
| **Rule**          | One entry in the ordered list: a path selector, an `intent`, and what it requires |
| **Governed file** | A file some rule matches. Ungoverned files are not counted by `check`             |
| **Preset**        | A shipped config you can delete without changing behaviour                        |

"Harness" alone is ambiguous — the industry calls an agent harness a harness too. This product is
always written out in full. The complete glossary is [`GLOSSARY.md`](GLOSSARY.md).

## Documentation

| where                                                        | what is in it                                                           |
| ------------------------------------------------------------ | ----------------------------------------------------------------------- |
| [`docs/index.md`](docs/index.md)                             | What the command does and why, its decision records and its reports      |
| [`docs/okf/`](docs/okf/)                                     | The pinned OKF v0.2 revision                                            |
| [`GLOSSARY.md`](GLOSSARY.md)                                 | The complete glossary                                                   |
| [`AGENTS.md`](../../AGENTS.md)                               | Conventions, decision records and agent instructions                    |

## Development

`npm run gate` at the repository root runs the full gate. Start at [`AGENTS.md`](../../AGENTS.md) — it names the traps a check can fall
into and report success over nothing.

Issues and discussion: [github.com/hancrafted/markdown-harness/issues](https://github.com/hancrafted/markdown-harness/issues).

## Licence

MIT — see [`LICENSE`](LICENSE).
