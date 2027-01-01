---
type: adr
id: HDEP-002
title: 'Version Ranges'
domain: harness-dep
rules: true
files: ['**/package.json', 'pnpm-workspace.yaml', '.yarnrc.yml', '.npmrc', 'harness.config.json']
paths: ['**/package.json', 'pnpm-workspace.yaml', '.yarnrc.yml', '.npmrc']
description: 'Every dependency is a ~ range or an exact pin, and .npmrc sets save-prefix=~ before the first install.'
---

# Version Ranges

## Context

A caret range lets a minor release change the build without anyone deciding to. A tilde range takes only patches, so a minor upgrade is always a reviewed change. npm writes a caret by default, so the project `.npmrc` sets the prefix before the first install; then `npm install <package>` complies without thought.

## Decision

### 1. Two range forms (📜 Rule: `dependency-range-form`)

1. Every `dependencies` and `devDependencies` entry of each `package.json` that git tracks MUST be `~x.y.z` or an exact `x.y.z`. Carets, wildcards, dist-tags, comparison ranges, URLs and `file:` or `link:` specs fail. Test data in an `acceptance/` folder is not checked, because it shows what a command reads or writes.
2. A dependency that names another workspace package of the same repository MAY be `*`, `workspace:*`, `workspace:~` or `workspace:^`, since the package manager links the workspace folder.
3. A `catalog:` reference MAY stand for a range; the entry it names, in `catalog` or `catalogs` of `pnpm-workspace.yaml`, of yarn's `.yarnrc.yml` or of the root `package.json`, MUST itself be `~x.y.z` or an exact `x.y.z`.
4. The workspace manifests are the folders of the root `workspaces` field and of the `packages` list in `pnpm-workspace.yaml`.

### 2. Tilde by default (📜 Rule: `npmrc-save-prefix`)

1. The project `.npmrc` MUST carry `save-prefix=~`, and it MUST be in place before the first install.
2. A repository that declares yarn or bun is skipped: `packageManager` names it, or, with none declared, a `yarn.lock`, `.yarnrc.yml`, `bun.lock` or `bun.lockb` sits there and no `package-lock.json` or `pnpm-lock.yaml` does. Neither reads `.npmrc` for the prefix.

## Do's and Don'ts

### Do's

1. **DO** write every entry as `~x.y.z` or `x.y.z`. (Decision 1, 📜 Rule: `dependency-range-form`)
2. **DO** keep `save-prefix=~` in `.npmrc`. (Decision 2, 📜 Rule: `npmrc-save-prefix`)
3. **DO** pin exactly when two packages must share one version. (Decision 1)

### Don'ts

1. **DON'T** write `^1.2.3`, `*` or `workspace:*` for a package outside the repository, `latest`, `>=1`, a git URL or a `file:` link. (Decision 1)
2. **DON'T** pass a caret range on the command line; npm keeps it as written. (Decision 1)

## Consequences

**Positive:**

1. **Reproducible installs** from the first run.
2. **Deliberate upgrades:** a minor bump is a reviewed change.

**Negative:**

1. **More upgrade work:** minor releases need an explicit bump.

**Risks:**

1. **Security patches in a new minor are missed.** **Mitigation:** the security scan and a scheduled dependency review report them.

## Compliance and Enforcement

**Not built yet:** rules without a setting, and the check of a `package.json` that is neither the root one nor a workspace manifest. The Story `lint-plugin` builds them. Until then, `dependency-range-form` checks the root `package.json`, every workspace manifest and the catalogs, and an `adrExemptions` glob in `harness.config.json` can exempt a file.

1. **Rules** (archgate, error): `dependency-range-form` on every `package.json` that §1.1 covers and on the catalogs of `pnpm-workspace.yaml`, `npmrc-save-prefix` on `.npmrc`. Neither reads a setting (HADR-004 adr-rules-files).

**Exceptions:** raise a separate ADR; human approval required.

## References

- [HDEP-001 Dependency Admission Bar](./HDEP-001-dependency-admission-bar.md)
- [HADR-004 ADR Rules Files](./HADR-004-adr-rules-files.md)
- [npm package.json dependencies](https://docs.npmjs.com/cli/configuring-npm/package-json#dependencies)
- [npm config save-prefix](https://docs.npmjs.com/cli/using-npm/config#save-prefix)
