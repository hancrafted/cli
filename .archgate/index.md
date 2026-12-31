---
title: All ADRs
description: The rules for architecture, code, tests, dependencies, documents, evals and `hancrafted update`, one line for each ADR. Open it before you design a change or write a new ADR.
type: index
---

# All ADRs

An ADR constrains how this repository is built. The list is generated from the frontmatter of the ADRs: run
`npm run gen:agents` after you add, rename or describe one. HADR-002 §1 allows only ADRs in `adrs/`, so the index is one
folder above.

<!-- adrs:start -->

- [ARCH-001 One Binary, One Command Contract](adrs/ARCH-001-one-binary-one-command-contract.md) - One compiled binary, every command behind the kernel Command contract, and packages/cli as the only composition root.
- [ARCH-002 Ports in Kernel, Adapters in Host](adrs/ARCH-002-ports-in-kernel-adapters-in-host.md) - kernel holds types only: the Command contract, port interfaces and branded primitives. host holds the Node adapters that implement them. An interface enters kernel when a second package needs it or when it needs a Node builtin.
- [ARCH-003 Workspace Package Graph](adrs/ARCH-003-workspace-package-graph.md) - The workspace packages and the only dependency edges allowed between them, carried by zoneGlobs, enforced on imports by fallow zones and on manifests by a rule.
- [ARCH-004 Embedded Assets Through the Generated Manifest](adrs/ARCH-004-embedded-assets-through-the-generated-manifest.md) - Assets reach code through the kernel Assets port; the compiled binary embeds them through a generated table; no file outside host reads its own location, which the binary does not have.
- [ARCH-005 The Machine-Wide Slot Pool](adrs/ARCH-005-machine-wide-slot-pool.md) - The CPU pool shared by every process on a machine is optional: it sits behind one kernel interface, one flag and one import in cli, so removing it is a deletion and a pool-off run asks for the same step sizes as before.
- [ARCH-006 The Update Manifest](adrs/ARCH-006-update-manifest.md) - hancrafted update reads one committed record of hashes, .hancrafted/manifest.json: its fields, its key kinds, and what it may record.
- [ARCH-007 The Update Manifest Compatibility Promise](adrs/ARCH-007-update-manifest-compatibility-promise.md) - Every binary reads and updates, with no conflict of its own making, every manifest a released binary wrote; a manifest shape change raises HANCRAFTED_VERSION.
- [ARCH-008 Update Ownership Policies and the Decision Table](adrs/ARCH-008-update-ownership-policies-and-decision-table.md) - Every part update ships has one of three ownership policies, and one pure table decides what update and init may do with it.
- [ARCH-009 What Force and Keep Take](adrs/ARCH-009-what-force-and-keep-take.md) - Which refusals a bare --force, a --force=<path> and a --keep=<path> override, and the refusals no flag overrides.
- [ARCH-010 Update Installed State](adrs/ARCH-010-update-installed-state.md) - How update owns what it installs rather than writes: dev dependencies through npm, and skill folders through the skills installer and skills-lock.json.
- [ARCH-011 Update on Older Repos](adrs/ARCH-011-update-on-older-repos.md) - Where update takes a base when the manifest lacks one: the init commit in git, inferred setup choices, and the migrations of records older binaries wrote.
- [ARCH-012 Update Apply Order and Exit Codes](adrs/ARCH-012-update-apply-order-and-exit-codes.md) - Update applies all or nothing on a clean git tree, in a fixed order inside the checkpoint, and exits with one of six codes.
- [ARCH-013 Update Adopt](adrs/ARCH-013-update-adopt.md) - update --adopt gives a repo with a hand-written harness.config.json and no init commit its first manifest: no base from git, a match, differs or missing report per part, and a record only on an explicit --keep or --force run.
- [ARCH-014 This Repository Gates Itself](adrs/ARCH-014-this-repository-gates-itself.md) - The hooks, the gate script and CI of this repository run hancrafted from the source of the commit under test, never an installed release, and a check of this repository enters through extraVerifySteps.
- [ARCH-015 Packs Are the Source of Shipped ADRs](adrs/ARCH-015-packs-are-the-source-of-shipped-adrs.md) - A shipped ADR, its rule and its test live in packages/adr/packs, adr sync writes the copy in .archgate/adrs, and an ADR of this repository never uses a domain of a pack.
- [ARCH-016 What a Skill Must Look Like](adrs/ARCH-016-what-a-skill-must-look-like.md) - A SKILL.md stays under 500 lines and 5,000 tokens, links every reference file directly, passes the markdown config of its folder, and carries the shared context protocol when it keeps files for later sessions.
- [EVL-001 Skill Eval Layout](adrs/EVL-001-skill-eval-layout.md) - A skill eval contains only the promptfoo config, cases, fixtures and graders. Each suite has one case file named for its folder.
- [EVL-002 Case Identity and Scoring](adrs/EVL-002-case-identity-and-scoring.md) - A case has a stable ID, a reason and assertions that can fail. Its proof stays outside the input that promptfoo reads.
- [EVL-003 Fixture Claims](adrs/EVL-003-fixture-claims.md) - Each case names its intended fixture independently of the run config. Claims cover every fixture file and run offline.
- [EVL-004 Grader Contracts](adrs/EVL-004-grader-contracts.md) - A grader has one folder, a kind-specific entry, tests and examples. Cases resolve their graders and rubrics locally or in the shared grader folder.
- [HADR-001 ADR Content](adrs/HADR-001-adr-content.md) - What an ADR holds: one decision, no project-specific prose, project values in harness.config.json, and a size budget.
- [HADR-002 ADR Layout and Frontmatter](adrs/HADR-002-adr-layout-and-frontmatter.md) - Where ADR files sit and what their frontmatter declares: a flat .archgate/adrs/, the required keys led by type: adr, a registered domain, and inline glob lists.
- [HADR-003 ADR Body Shape](adrs/HADR-003-adr-body-shape.md) - The body every ADR carries: six canonical sections, numbered Decision anchors and numbered Do's and Don'ts blocks.
- [HADR-004 ADR Rules Files](adrs/HADR-004-adr-rules-files.md) - What a companion rules file owes: a sibling test on the shared stand-in, a provenance tag in every message, the error tier, no imports, and the 250-line cap with one standing exception.
- [HADR-005 ADR Symlink for Claude Code Rules](adrs/HADR-005-adr-symlink-claude-rules.md) - Each ADR with a non-empty paths: has a real .claude/rules symlink, so Claude Code loads it on a matching read; no link without a scope, and no orphan.
- [HADR-006 ADR Rule Markers](adrs/HADR-006-adr-rule-markers.md) - Each companion rule is marked once in Decision and once in Do's and Don'ts, and every marker names a rule its rules file declares.
- [HCODE-001 Lint and Format Toolchain](adrs/HCODE-001-lint-and-format-toolchain.md) - Which tools lint, format, type-check and guard the dependency graph: oxlint (type-aware), oxfmt, TypeScript 7, and fallow for boundaries and mutation; no ESLint or Prettier.
- [HCODE-002 No Suppression Directives](adrs/HCODE-002-no-suppression-directives.md) - No inline eslint-*, oxlint-* or fallow-* suppression directive in governed code: an exception lives in reviewed tool config, behind a glob, with its reason.
- [HCODE-003 Comments](adrs/HCODE-003-comments.md) - Governed code carries no prose comment: a reason moves down a ladder into a name, a type, a test, a pointer marker or the commit body. Only registered markers survive, and JSDoc on exports is allowed only in the files harness.config.json lists.
- [HCODE-004 Pointer Markers](adrs/HCODE-004-pointer-markers.md) - A pointer marker (decision:, spec:, evidence:, debt:) names one in-repo target, sits directly above its code, and its target is checked offline; an external URL fails.
- [HCODE-005 Naming](adrs/HCODE-005-naming.md) - A name is a glossary term, the value's role and its unit; units are suffixes spelled in full, and abbreviated unit suffixes fail.
- [HCODE-006 Escalated Tech Debt](adrs/HCODE-006-escalated-tech-debt.md) - A shortcut is escalated before it is built and recorded in a repo file that names the unit removing it; an adrExemptions glob is such a shortcut, and the unit it names must still be open in the audit todo; a debt record names an open unit the same way.
- [HDEP-001 Dependency Admission Bar](adrs/HDEP-001-dependency-admission-bar.md) - The four signals a new dependency is screened against before a human approves it, and where a missed signal is recorded.
- [HDEP-002 Version Ranges](adrs/HDEP-002-version-ranges.md) - Every dependency is a ~ range or an exact pin, and .npmrc sets save-prefix=~ before the first install.
- [HDEP-003 Dependency Graph Base](adrs/HDEP-003-dependency-graph-base.md) - The base rules every dependency graph obeys: no cycles, no orphan modules, no production import of a devDependency, no unresolvable import, no source import of a test, and every file in a zone with a rule.
- [HDOC-001 Document Folders](adrs/HDOC-001-document-folders.md) - The path of a document says what kind it is: product, decision-records or reports, in the root docs/ or in the docs/ of its domain. A folder starts with its first document and is named in the markdown config.
- [HDOC-002 Document Types and Fields](adrs/HDOC-002-document-types-and-fields.md) - The six document types and the frontmatter that each one requires: title, description and type everywhere, a date on a report, a status on a decision record.
- [HDOC-003 Decision Records](adrs/HDOC-003-decision-records.md) - When a decision is an ADR and when it is a decision record, and why only decisions that hold today are kept.
- [HDOC-004 Glossaries](adrs/HDOC-004-glossaries.md) - One glossary for the shared words and one for each domain, linked from one map, with only terms that the Maintainer accepted.
- [HDOC-005 Approval of a Decision Record](adrs/HDOC-005-approval-of-a-decision-record.md) - How the verified list of a decision record shows that a person approved it, who may add an entry, and when it must go.
- [HMOD-001 Source Layout](adrs/HMOD-001-source-layout.md) - Every source file under a src/ folder sits in a flat Package that packageGlob in harness.config.json names; root files are entry points, subfolders are private, and no barrel re-exports a subtree.
- [HMOD-002 File Classifiers and Names](adrs/HMOD-002-file-classifiers-and-names.md) - Position decides the public surface and one suffix decides the discipline: root files have no classifier, every deeper file has exactly one of .pure, .impure, .types or .test, and every name is a kebab-case subject.
- [HMOD-003 The types Classifier](adrs/HMOD-003-types-classifier.md) - Every exported type declaration lives in a .types file, and a .types file holds declarations only: no runtime value, no runtime import, no executable statement.
- [HMOD-004 The pure Classifier](adrs/HMOD-004-pure-classifier.md) - A .pure file holds members whose result is a function of their arguments alone: no ambient read, no Node builtin but node:path, no import of an .impure file, no mutation of arguments or module state.
- [HMOD-005 The impure Classifier](adrs/HMOD-005-impure-classifier.md) - The impure classifier is the last resort for files with dependencies or effects: effects sit at the edges of a call, and deterministic logic moves to a .pure file that takes its data as arguments.
- [HMOD-006 Package Boundaries](adrs/HMOD-006-package-boundaries.md) - Packages import each other only through entry points, never through private internals or tests/, the allowed directions come from harness.config.json zones, and only a Package declared gate: true reaches Node builtins.
- [HTEST-001 Test Determinism](adrs/HTEST-001-test-determinism.md) - A test is deterministic and proves real behaviour: no mocks, spies, snapshots, skipped or focused tests, ambient clocks or ambient randomness.
- [HTEST-002 Test Shape](adrs/HTEST-002-test-shape.md) - Every test file splits into success cases, failure cases and edge cases, and every test body carries ARRANGE, ACT and ASSERT markers.
- [HTEST-003 Test Lanes](adrs/HTEST-003-test-lanes.md) - Tests run in lanes chosen by file suffix: a fast lane with a budget per test, 3 s by default, measured inside a CPU lease, a .slow lane for changed code and nightly, a .build lane after a build, an .acceptance lane for the cases that define what users rely on, and a .live lane that only an explicit opt-in runs.
- [MD-001 Conformance Fixtures Are the Spec](adrs/MD-001-conformance-fixtures.md) - The markdown conformance fixtures define what the markdown command answers; one data-driven test runs them, and changing an expected file is a contract change.

<!-- adrs:end -->
