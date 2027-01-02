---
title: The contract of the new project config
description: The keys, types, defaults and rules of `hancrafted.config.yaml`, and where each key of today goes. Open it before you write code or a case that reads the new config.
type: report
date: 2027-01-01
---

# The contract of the new project config

`hancrafted.config.yaml` replaces `harness.config.json` and `markdown-harness.config.yaml` during the refactoring that [ticket 98](https://github.com/hancrafted/cli/issues/98) plans. The Maintainer approved this contract on 31 December 2026. The Story `one-config` builds it part by part. A gap test in the Acceptance suites marks each key that no code reads yet.

The review of [pull request 127](https://github.com/hancrafted/cli/pull/127) changed these keys on 1 January 2027. [The proposed ADR texts](refactoring-adr-texts.md) give the reasons:

- `verify.gitHooks` is a map from a hook to its plan. `false` drops a hook. The hooks must be installed only when the project chose `husky` or sets this key, and only in a plan with `preflight`.
- `verify.plans.<name>.preflight` is new. It says whether the plan checks the checkout first, as `all`, `commit` and `push` do today.
- `safety.allowUnlimitedShell` and `runs.keep` are new.
- `typecheck` is a new integration.
- `adr.exemptions`, `project.sourceFiles`, `project.publicApiFiles` and `project.packageFolders` are gone, because an ADR rule reads no setting any more. The values stand in `.oxlintrc.json`. The script that writes the config of fallow also read `packageGlob`; it treats every zone in the same way now.
- `project.documentFolders` stays for `hancrafted markdown check`. Its default is now empty, so that no project fails before it names a folder.
- Later answers changed rules 1, 7 and 10, added rules 12 and 13 and changed the comments of `--root`, `nested`, `project.baseBranch`, `project.documentFolders`, `safety`, `runs`, `evals` and the `lane` of a step. No key changed.

## Rules that a type cannot state

1. **Discover.** The nearest config above a file governs it, alone. The topmost one is the root. `nested.folders` and `nested.excludeFolders` of the root say where nested configs count. An excluded config is ignored, and its files belong to the next config above. `markdown audit` lists the configs that count with the files of each rule (`nestedConfigs`), the excluded ones (`excludedConfigs`), those outside `nested.folders` (`outsideConfigs`) and those without `extends` (`withoutExtends`).
2. **Resolve.** Without `extends`, a config inherits no nestable key. With it, the chain is merged: the nearest single value wins, maps merge by key, `rules` are tried from the nearest config to the farthest, and other lists are replaced. All configs are resolved before the first file is checked.
3. Inherited paths keep their meaning from the file that declares them, and reach only files inside the folder of the nested config.
4. Keys that are not nestable always come from the root. A nested config that sets a key outside `nested.allowedKeys` is refused with file and line. So are unknown keys, cycles and missing parents.
5. **Paths.** `*` is any text inside one name, `**` any number of folders. Case always counts. A wildcard matches no dot folder.
6. When several entries of `indexes.folders` match a folder, the nearest config wins, then an exact path beats a pattern. Two patterns with different settings for one folder are refused. A pattern skips folders without the index file; an exact path without it fails.
7. A named `--config` is used alone, with its `extends`. The run ignores nested configs and writes no pass stamp, so a lax config cannot approve a push. `--root` without `--config` is refused.
8. Only `succeeded` and `helpShown` may be 0. A broken config uses the default exit codes.
9. Every chosen integration with a check needs a step in the plan that `verify.gitHooks` names for `pre-push`, and in the plan `push` when that hook is `false`. Otherwise the config is refused.
10. An agent may change the config, also `safety`. `hancrafted verify` compares the resolved config with the one at the merge base with the target branch, and refuses a weakening without an approval in `.hancrafted/approvals.json`. ARCH-022 agent-permissions §4 lists the weakenings and says which branch and which approval count.
11. A step with the id of a shipped one may leave out any key, and keeps the shipped value there. A new step needs `command`, `lane` and `runsIn`. `runsIn` names at least one plan: delete a step that must not run.
12. Every folder ends with a slash. One without it is a wrong config, and the message names the right spelling.
13. A project that has only `harness.config.json` or `markdown-harness.config.yaml` is refused. The message names the file and `hancrafted init`. With both an old file and the new one, only the new one counts. ARCH-019 one-config §4 says when this check goes.

## Where each key of today goes

| Today | New |
| --- | --- |
| `baseBranch` | `project.baseBranch` |
| `docsGlobs`, `docsFolders` | `project.documentFiles`, `project.documentFolders` |
| `sourceGlobs`, `jsdocGlobs`, `packageGlob` | gone; settings of the hancrafted plugin in `.oxlintrc.json` |
| `zoneGlobs`: `globs`, `allow`, `gate`, `pure` | `project.zones`: `files`, `mayImport`, `mayUseNode`, `pure` |
| `adrPacks` | `adr.packs` |
| `adrExemptions`, `adrExemptionUnits` | gone; an override in `.oxlintrc.json` with its reason and a ticket |
| `integrations`, `oxlintRules`, `ciBinary` | `init.integrations`, `init.lintRules`, `init.ciBinary` |
| the integrations `markdown-harness`, `eval`, `eval-manual` | `markdown`, `evals`, `evals-manual` |
| `hooks`, `huskyHooks` | `verify.gitHooks`, a map from hook to plan; `init` installs them when `husky` is chosen |
| `testBudgetMilliseconds` | `verify.testBudgetMilliseconds` |
| `buildScript`, `buildGlobs` | `verify.build.script`, `verify.build.inputFiles` |
| `mutationMinScore`, `mutationTimeBudgetSeconds` | `verify.mutation.minScorePercent`, `verify.mutation.timeBudgetSeconds` |
| `extraVerifySteps`: `plans`, `phase`, `outputs` | `verify.steps`: `runsIn`, `outputFiles` |
| `slots: "on"` | `slots.enabled: true` |
| `frontmatter`, `body-structure`, `indexes` | `markdown.frontmatter`, `markdown.bodyStructure`, `markdown.indexes` |
| `excludeFiles`, `types` in a rule | `exclude`, `documentTypes`; `ruleId` stays |
| `unknownKeys`, `undefinedHeadings: forbid` | `unknownFields`, `unknownHeadings: forbidden` |
| `assess.stale`, `itemMaxLength` | `staleInstruction`, `maxItemLength` |
| `allowed: [{ title }]` of a heading | `allowed: [{ value }]` |
| `indexes.directories`, `descriptionSource` | `markdown.indexes.folders`, `descriptionFile` |
| user file: `slotProfile`, `slotProfiles` | user file: `slots.profile`, `slots.profiles` |

## Example with defaults and options

```yaml
# hancrafted.config.yaml: the root config of an imaginary project, "shop".
#
# HOW TO READ THIS EXAMPLE
#   default:  what applies when you leave the key out
#   options:  every other value the key takes
#   NEW       this ability does not exist today
# No key is required. A project that only checks documents needs only the section `markdown`.
#
# HOW KEYS ARE NAMED
#   ...Files     a list of glob patterns for files       ...Folders  a list of folders, each with a trailing slash
#   ...File      one path                                ...Folder   one folder
#   min... max...            a limit                     ...Milliseconds, ...Percent   a unit, always written out
#   allowed / forbidden      the only pair for "may / may not"
#   true / false             every switch; never "on" / "off"
#   A map (id: {...})        when order does not matter. `extends` merges a map entry by entry.
#   A list                   when order matters, or for plain values.
#
# HOW PATHS ARE WRITTEN
#   `*` is any text inside one name, `**` is any number of folders. Upper and lower case always count.
#   docs/ is that folder alone. docs/*/ is each folder directly in it. docs/**/ is docs/ and every folder below.
#   A wildcard never matches a dot folder; write its name instead. YAML needs quotes when a pattern starts with `*`.
#
# WHICH CONFIG COUNTS
#   1. Discover: the nearest hancrafted.config.yaml above a file governs it, alone. The topmost one is the root.
#   2. Resolve: without `extends`, a config says only what it contains. With `extends`, it is merged with its parent,
#      which can extend another one:
#        single value   the nearest wins
#        map            merged by key, the nearest wins
#        rules          own rules first, then those of the parent, then those of its parent; the first match wins
#        other lists    replaced
#   `--root <dir>` and `--config <file>` work on every command (NEW for all but `markdown`),
#   except `markdown query`, which reads no documents and takes only --config. A config that you name
#   with --config is used alone: nested configs are ignored, and the run writes no pass stamp.
#   `--root` needs `--config`, so that a call always says which config applies.

# The release that wrote the generated files. `hancrafted update` changes it.
hancraftedVersion: '0.4.0'

# Another config to start from, relative to this file. Never a URL.
# default: none. The shipped defaults always apply below your values.
# extends: ../company/hancrafted.config.yaml

# ---------------------------------------------------------------------------------------------------------------------
# nested: which configs in subfolders count, and what they may change. NEW
# ---------------------------------------------------------------------------------------------------------------------
nested:
  # Where to look for nested configs. default: everywhere. Files that git ignores are never searched.
  folders: ['**/']

  # Where not to look. A config in here is ignored, so its files belong to the next config above. default: []
  # `markdown audit` lists the configs that count, the ones left out here and the ones outside `folders`.
  excludeFolders: ['packages/*/fixtures/**/']

  # The keys that a nested config may set. Any other key there is refused with its file and line.
  # default: exactly these five.
  # options: also markdown.fieldRoles, verify.testBudgetMilliseconds
  # never:   every other key, because it describes the whole project or keeps a check strict.
  allowedKeys:
    - markdown.frontmatter
    - markdown.bodyStructure
    - markdown.indexes
    - evals.suiteFolders
    - evals.sharedFolder

# ---------------------------------------------------------------------------------------------------------------------
# exitCodes: the number for each outcome. NEW
# A command returns the name of an outcome, never a number. Only this map knows the numbers.
# The values below are the defaults, so you can leave the section out.
# options: any whole number from 1 to 255. Only `succeeded` and `helpShown` may be 0, or a failed gate would look green.
# When this file itself is broken, the defaults apply.
# ---------------------------------------------------------------------------------------------------------------------
exitCodes:
  succeeded: 0 # fixed: git and CI read 0 as success
  helpShown: 0 # `hancrafted` without a command. Set 2 to make an empty command fail in CI.
  answeredNo: 1 # the command did its work, and the answer is no: a gate failed, or changes are due
  invalidCall: 2 # wrong arguments or a wrong config
  environmentFailed: 3 # a tool, the disk, the network or git failed; also every unexpected error
  interrupted: 130 # Ctrl+C
  terminated: 143 # stopped by the system

# ---------------------------------------------------------------------------------------------------------------------
# project: facts about the repository that several commands share.
# ---------------------------------------------------------------------------------------------------------------------
project:
  # The branch that pull requests merge into, without `origin/`.
  # default: the default branch of origin, then git's init.defaultBranch, then main
  # Another name needs the approval of a person, like a looser value in `safety`.
  baseBranch: main

  # A commit that touches only these files skips the code checks. default: []
  documentFiles: ['*.md', 'docs/**/*.md', 'packages/*/docs/**/*.md']

  # Where documents live. `markdown check` fails for a folder in here with a document that no rule governs,
  # and for a docs folder that this config names elsewhere but not here. default: [], then nothing is demanded.
  documentFolders: ['docs/', 'packages/*/docs/']

  # Which part may import which. The first zone that matches a file wins.
  # default: no zones, so only cycles are checked
  zones:
    contracts: { files: ['packages/contracts/src/**'], mayImport: [] }
    adapters:
      files: ['packages/adapters/src/**']
      mayImport: [contracts]
      mayUseNode: true # default: false. Only such a zone may import Node builtins.
      # pure: true # default: false. No file here may import a module with effects. A `*.pure.ts` file never may.
    checkout: { files: ['packages/checkout/src/**'], mayImport: [contracts] }

# ---------------------------------------------------------------------------------------------------------------------
# safety: layers that protect the machine and the checks. NEW
# The first three show their default. A looser value needs the approval of a person, also `protectConfig: false`.
# Every run records which layers were off.
# ---------------------------------------------------------------------------------------------------------------------
safety:
  sandbox: true # run agents in the sandbox of their agent harness, where it has one
  # `verify` refuses a weaker config than on the target branch until a person approves it, and an eval restores
  # this file, nested configs and hook files of the repository when an agent changed them.
  protectConfig: true
  trackerWrites: false # true: agents may create and change tickets

  # Agent harnesses that may run although nothing limits their shell. Without an entry, such a run is refused. default: []
  # With `sandbox: false`, this also holds for an agent harness whose only limit is its sandbox: codex and antigravity.
  # allowUnlimitedShell: [codex]

# ---------------------------------------------------------------------------------------------------------------------
# runs: the record of each run: version, start, command, outcome, duration, the safety layers that were off, and the
# tokens of each model. Never a prompt or a reply. One JSON file for each run. `hancrafted runs export` prints them. NEW
# Recording cannot be switched off (PV-03 observe-every-run).
# ---------------------------------------------------------------------------------------------------------------------
runs:
  folder: .hancrafted/runs/ # default. Ignored by git.
  keep: 1000 # default. The newest records that stay.

# ---------------------------------------------------------------------------------------------------------------------
# init: what `hancrafted init` and `hancrafted update` install and keep current.
# ---------------------------------------------------------------------------------------------------------------------
init:
  # Every check in this list must run before a push, and a missing tool fails the push. default: []
  # A check that is not in this list still runs when its tool is there, and is skipped when not.
  # To drop a check that is there, change its step in verify.steps.
  # options: also typecheck, knip, mutation, agent-docs, claude-settings, skills, nightly, trivy, dependabot, evals-manual
  integrations: [archgate, oxlint, oxfmt, vitest, fallow, markdown, verify, husky, github-ci, evals]

  # Size limits that oxlint enforces. default: all five
  lintRules: [complexity, max-lines-per-function, max-params, max-depth, max-lines]

  # Only for a project whose CI builds its own hancrafted binary. default: none, CI uses the released one
  # ciBinary: { command: npm run build:binary, path: dist/hancrafted-linux-x64 }

# ---------------------------------------------------------------------------------------------------------------------
# verify: the gate.
# ---------------------------------------------------------------------------------------------------------------------
verify:
  # The plan that each hook runs. These are the defaults. The gate fails without an installed hook only when the
  # project chose husky or sets this key, and only in a plan with `preflight: true`.
  # options: any plan, also one of your own. false: no such hook.
  # The hook file always stays the same. It says which hook it is, and verify looks up the plan here.
  # Every chosen integration needs its check in the plan of pre-push.
  gitHooks:
    pre-commit: commit
    pre-push: push

  # The longest time for one fast test. CI fails above it, a local run warns. default: 3000
  testBudgetMilliseconds: 3000

  # default: no build step
  build:
    script: build # a script in package.json
    inputFiles: ['packages/*/src/**', 'package.json'] # build on push only when one of these changed. default: []

  # Used only with the integration `mutation`. Both values are the defaults.
  mutation:
    minScorePercent: 60 # the nightly gate fails below it
    timeBudgetSeconds: 300 # before a push, start no new mutant after this time

  # A plan is a named selection of steps. Shipped plans are defined the same way and stay:
  # quick, commit, all, push, static, unit, slow, nightly, build, acceptance. NEW: a project can add its own.
  plans:
    docs:
      audience: developer # options: ci (a slow test fails instead of warning)
      changes: since-base # which files count as changed. options: all, staged
      # Check node_modules, the hooks and the links first. default: false. Shipped with true: all, commit, push.
      preflight: false

  # A step is one check. Shipped steps have the same form, so you can change one by its id.
  steps:
    # A step of your own.
    links:
      command: npm
      args: [run, -s, check:links]
      lane: docs # runs for every change. options: code (not for document-only changes), always, slow, build, mutation
      # Another lane needs the approval of a person, like a looser value in `safety`.
      runsIn: # steps in the same phase run at the same time
        - { plan: all, phase: 1 }
        - { plan: push, phase: 1 }
        - { plan: docs, phase: 1 }

    # The same step can sit in another phase of another plan. Today that takes two entries.
    acceptance:
      command: npm
      args: [run, -s, test:acceptance]
      lane: code
      runsIn:
        - { plan: all, phase: 3 }
        - { plan: push, phase: 4 }
      outputFiles: [reports/acceptance.json] # must be new after the step, or it fails. default: []
      showOutput: true # print the output also when it passes. default: false
      # advisory: true                         # report a failure but do not fail the plan. default: false
      # failureHint: 'Run npm run test:acceptance -- <case>'

    # A shipped step, changed. NEW. Keys you leave out keep the shipped value.
    # `args` beside a plan replaces the args of the step in that plan.
    # lint:
    #   runsIn: [{ plan: quick, phase: 1, args: ['.', '--quiet'] }, { plan: push, phase: 2 }]

# ---------------------------------------------------------------------------------------------------------------------
# markdown: what documents must look like.
# ---------------------------------------------------------------------------------------------------------------------
markdown:
  # Which field plays which part, so that a project can use names of its own. NEW. These are the defaults.
  fieldRoles:
    title: [title, name] # the first one that a file has
    description: [description]
    staleAfter: stale_after

  frontmatter:
    # What `markdown assess` tells an agent about an outdated file. A rule can have its own.
    # default: none, and `assess` never answers REVIEW
    staleInstruction: This file is past its review date. Tell the user before you rely on it.

    # The first rule that matches a file wins, and only that rule applies. A file without a rule is not checked.
    rules:
      - ruleId: index
        intent: An index is one step on the way to a document. Write its title and description by hand.
        # Choose files with `folders` and `fileNames`; one of them is enough. With both, a file must match both.
        # Wildcards are NEW here. A new package needs no new entry.
        folders: ['docs/**/', 'packages/*/docs/**/']
        fileNames: [index.md]
        fields:
          title: { presence: required, intent: Name what the folder is about. }
          description: { presence: required, intent: Say when to open the folder. }

      - ruleId: report
        intent: A report says what was measured on a date. Nobody corrects it later.
        folders: [docs/reports/, packages/*/docs/reports/]
        exclude: [{ fileNames: ['draft-*.md'] }] # default: []
        unknownFields: forbidden # default: allowed
        fields:
          title:
            presence: required # default: optional. options: forbidden
            maxLength: 120 # also minLength
            intent: Name the subject. # shown to the agent that writes the file
          type:
            presence: required
            allowed: [{ value: report, intent: What was measured or tried. }]
          date: { presence: required, pattern: '^\d{4}-\d{2}-\d{2}$' }
          stale_after: { format: datetime } # options: uri, actor
          sources: { minItems: 1, maxItems: 20, maxItemLength: 300 } # limits for a list
        # Also possible: exactlyOneOf, anyOf, allOf, each with a list of field names.

      - ruleId: changelog
        intent: The changelog carries no frontmatter.
        folders: [./]
        fileNames: [CHANGELOG.md]
        frontmatter: forbidden # the only value. It excludes `fields`.

  bodyStructure:
    rules:
      - ruleId: report-body
        intent: A reader finds the result first.
        folders: [docs/reports/, packages/*/docs/reports/]
        documentTypes: [report] # only files whose `type` is in this list. default: all
        maxLevel: 3 # deepest heading. default: no limit
        unknownHeadings: allowed # default. options: forbidden
        headings:
          - purpose: heading # one heading. options: enumeration (a repeated heading, with minCount and maxCount)
            level: 2
            allowed: [{ value: Result, intent: The answer in a few sentences. }] # or `pattern`
            presence: required # default. options: optional
            mayHold: [prose, unordered-list] # default: anything. options: also ordered-list

  indexes:
    descriptionFile: index.md # default. The file whose frontmatter describes its folder.
    folders: # `markdown index` writes the list in the index.md of each folder. A pattern skips folders without one.
      docs/**/: {}
      packages/*/docs/**/: {}
      docs/reports/: { entryFields: [date] } # fields shown behind each entry. default: []. An exact path beats a pattern.
    blocks: # a list inside any other file, between two markers. NEW (ticket 75, index-into-section)
      domains: # the marker: <!-- domains:start --> and <!-- domains:end -->
        target: AGENTS.md
        sources: { folders: [packages/*/docs/], fileNames: [index.md] }
        link: true # default. false: list the title without a link, as for skills

# ---------------------------------------------------------------------------------------------------------------------
# adr: the shipped rules.
# ---------------------------------------------------------------------------------------------------------------------
adr:
  # Optional packs. The core pack is always installed. default: []
  # options: the names that `hancrafted adr packs list` prints
  packs: [hmod, evl]

# ---------------------------------------------------------------------------------------------------------------------
# evals: where eval suites are. Agent, judge and variables stay in the promptfooconfig.yaml of a suite, because they
# belong to that suite: `variables` beside `agent` names the variables that the agent gets, and `shellCommands` in the
# metadata of a case names the shell commands that it may run.
# ---------------------------------------------------------------------------------------------------------------------
evals:
  suiteFolders: [evals/skills/] # default. Each subfolder is one suite.
  sharedFolder: evals/shared/ # default. Graders and fixtures that several suites use.

# ---------------------------------------------------------------------------------------------------------------------
# slots: the CPU budget that all runs on this machine share. The sizes are a setting of the user, not of the project.
# ---------------------------------------------------------------------------------------------------------------------
slots:
  enabled: true # default. false: this project ignores the shared budget
```

## Types

```ts
export type FilePattern = string;
export type FolderPath = string;
export type FolderPattern = string;
export type FileNamePattern = string;
export type FilePath = string;
export type RegularExpression = string;

export interface RootConfig {
  hancraftedVersion?: string;
  extends?: FilePath;
  nested?: NestedSettings;
  exitCodes?: Partial<ExitCodes>;
  project?: ProjectConfig;
  safety?: SafetyConfig;
  runs?: RunsConfig;
  init?: InitConfig;
  verify?: VerifyConfig;
  markdown?: MarkdownConfig;
  adr?: AdrConfig;
  evals?: EvalsConfig;
  slots?: SlotsConfig;
}

export interface NestedConfig {
  extends?: FilePath;
  markdown?: MarkdownConfig;
  evals?: EvalsConfig;
  verify?: Pick<VerifyConfig, 'testBudgetMilliseconds'>;
}

export interface UserConfig {
  slots?: UserSlotsConfig;
}

export type NestableKey =
  | 'markdown.frontmatter'
  | 'markdown.bodyStructure'
  | 'markdown.indexes'
  | 'markdown.fieldRoles'
  | 'evals.suiteFolders'
  | 'evals.sharedFolder'
  | 'verify.testBudgetMilliseconds';

export interface NestedSettings {
  folders?: readonly FolderPattern[];
  excludeFolders?: readonly FolderPattern[];
  allowedKeys?: readonly NestableKey[];
}

export interface ExitCodes {
  succeeded: 0;
  helpShown: number;
  answeredNo: number;
  invalidCall: number;
  environmentFailed: number;
  interrupted: number;
  terminated: number;
}

export interface ProjectConfig {
  baseBranch?: string;
  documentFiles?: readonly FilePattern[];
  documentFolders?: readonly FolderPattern[];
  zones?: Readonly<Record<string, Zone>>;
}

export interface Zone {
  files: readonly FilePattern[];
  mayImport: readonly string[];
  mayUseNode?: boolean;
  pure?: boolean;
}

export interface SafetyConfig {
  sandbox?: boolean;
  protectConfig?: boolean;
  trackerWrites?: boolean;
  allowUnlimitedShell?: readonly AgentHarnessId[];
}

export type AgentHarnessId = 'claude' | 'copilot' | 'codex' | 'antigravity';

export interface RunsConfig {
  folder?: FolderPath;
  keep?: number;
}

export type IntegrationId =
  | 'archgate'
  | 'oxlint'
  | 'oxfmt'
  | 'vitest'
  | 'typecheck'
  | 'knip'
  | 'fallow'
  | 'mutation'
  | 'markdown'
  | 'agent-docs'
  | 'verify'
  | 'claude-settings'
  | 'husky'
  | 'skills'
  | 'github-ci'
  | 'nightly'
  | 'trivy'
  | 'dependabot'
  | 'evals'
  | 'evals-manual';

export type GitHook = 'pre-commit' | 'pre-push';

export interface InitConfig {
  integrations?: readonly IntegrationId[];
  lintRules?: readonly string[];
  ciBinary?: CiBinary;
}

export interface CiBinary {
  command: string;
  path: FilePath;
}

export interface VerifyConfig {
  gitHooks?: Readonly<Partial<Record<GitHook, string | false>>>;
  testBudgetMilliseconds?: number;
  build?: BuildSettings;
  mutation?: MutationSettings;
  plans?: Readonly<Record<string, Plan>>;
  steps?: Readonly<Record<string, Step | StepChange>>;
}

export interface BuildSettings {
  script: string;
  inputFiles?: readonly FilePattern[];
}

export interface MutationSettings {
  minScorePercent?: number;
  timeBudgetSeconds?: number;
}

export interface Plan {
  audience: 'developer' | 'ci';
  changes: 'all' | 'staged' | 'since-base';
  preflight?: boolean;
}

export type Lane = 'always' | 'docs' | 'code' | 'slow' | 'build' | 'mutation';

export interface Step {
  command: string;
  args?: readonly string[];
  lane: Lane;
  runsIn: readonly PlanPosition[];
  integration?: IntegrationId;
  outputFiles?: readonly FilePath[];
  showOutput?: boolean;
  advisory?: boolean;
  beforeSnapshot?: boolean;
  failureHint?: string;
}

export type StepChange = Partial<Step>;

export interface PlanPosition {
  plan: string;
  phase: number;
  args?: readonly string[];
}

export interface MarkdownConfig {
  fieldRoles?: FieldRoles;
  frontmatter?: FrontmatterConfig;
  bodyStructure?: BodyStructureConfig;
  indexes?: IndexesConfig;
}

export interface FieldRoles {
  title?: readonly string[];
  description?: readonly string[];
  staleAfter?: string;
}

export interface FileSelector {
  folders?: readonly FolderPattern[];
  fileNames?: readonly FileNamePattern[];
}

export interface RuleHead extends FileSelector {
  ruleId: string;
  intent: string;
  exclude?: readonly FileSelector[];
}

export interface FrontmatterConfig {
  staleInstruction?: string;
  rules: readonly FrontmatterRule[];
}

export type FrontmatterRule = RuleHead & (FieldsPayload | NoFrontmatterPayload);

export interface NoFrontmatterPayload {
  frontmatter: 'forbidden';
}

export interface FieldsPayload {
  frontmatter?: never;
  fields?: Readonly<Record<string, FieldConstraints>>;
  unknownFields?: 'allowed' | 'forbidden';
  exactlyOneOf?: readonly string[];
  anyOf?: readonly string[];
  allOf?: readonly string[];
  staleInstruction?: string;
}

export interface FieldConstraints {
  intent?: string;
  presence?: 'required' | 'optional' | 'forbidden';
  format?: 'datetime' | 'uri' | 'actor';
  pattern?: RegularExpression;
  allowed?: readonly AllowedValue[];
  minLength?: number;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  maxItemLength?: number;
}

export interface AllowedValue {
  value: string | number | boolean;
  intent?: string;
}

export interface BodyStructureConfig {
  rules: readonly BodyStructureRule[];
}

export interface BodyStructureRule extends RuleHead {
  documentTypes?: readonly string[];
  maxLevel?: number;
  unknownHeadings?: 'allowed' | 'forbidden';
  headings?: readonly HeadingEntry[];
}

export type BlockKind = 'prose' | 'ordered-list' | 'unordered-list';

export interface HeadingEntry {
  purpose: 'heading' | 'enumeration';
  level: number;
  intent?: string;
  presence?: 'required' | 'optional';
  pattern?: RegularExpression;
  allowed?: readonly AllowedValue[];
  minCount?: number;
  maxCount?: number;
  mayHold?: readonly BlockKind[];
  headings?: readonly HeadingEntry[];
}

export interface IndexesConfig {
  descriptionFile?: string;
  folders?: Readonly<Record<FolderPattern, IndexFolder>>;
  blocks?: Readonly<Record<string, IndexBlock>>;
}

export interface IndexFolder {
  entryFields?: readonly string[];
}

export interface IndexBlock extends IndexFolder {
  target: FilePath;
  sources: FileSelector;
  link?: boolean;
}

export type AdrPack = string;

export interface AdrConfig {
  packs?: readonly AdrPack[];
}

export interface EvalsConfig {
  suiteFolders?: readonly FolderPattern[];
  sharedFolder?: FolderPath;
}

export interface SlotsConfig {
  enabled?: boolean;
}

export interface UserSlotsConfig {
  profile?: string;
  profiles?: Readonly<Record<string, SlotProfile>>;
}

export interface SlotProfile {
  cpuPercent?: number;
  pushReserveSlots?: number;
  maxToolSlots?: number;
  minTestSlots?: number;
  maxTestSlots?: number;
}
```
