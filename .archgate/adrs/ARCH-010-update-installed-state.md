---
type: adr
id: ARCH-010
title: 'Update Installed State'
domain: architecture
rules: false
files: ['packages/init/src/update/**/*.ts']
paths: ['packages/init/src/update/devdeps*', 'packages/init/src/update/skill-*', 'packages/init/src/update/effects*', 'packages/init/src/update/setup.impure.ts']
description: 'How update owns what it installs rather than writes: dev dependencies through npm, and skill folders through the skills installer and skills-lock.json.'
---

# Update Installed State

Status: accepted.

## Context

Init installs dev dependencies with npm and skill folders with `npx skills@1.9.1 experimental_install`. Neither is text the tool writes, so neither fits the manifest's digests directly (ARCH-006). npm rewrites `package.json` itself, and the skills installer replaces a whole folder, so a user's edit in either is lost without a warning unless update judges it first.

Options:

1. **Record installed trees in the manifest.** A digest of a whole folder or a lockfile churns with every install.
2. **Edit `package.json` and copy skill folders directly.** It duplicates npm and the installer, and drifts from them.
3. **Own the declaration, let the installer write, and judge the installed state against the installer's own record.** Chosen.

## Decision

### 1. Dev dependencies

1. Each dev dependency init installs MUST be a part of `package.json` `devDependencies`: an exact spec is a tool part at `~x.y.z`, a single `~` or `^` comparator on a full version (`^2.1.0`) a tool part at that range, and any other spec an add-only union part: a bare name, a tag, or a range such as `^6.4.0 || ^7.0.0 || ^8.0.0` or `>=5.1.2 <5.2.0`.
2. A union part with a range MUST be installed against the `package-lock.json` npm writes: the one at the nearest ancestor whose `package.json` `workspaces` (a list, or an object's `packages` list) covers the project folder, else the project's own. A member's entry at `<member>/node_modules/<name>` beats the hoisted `node_modules/<name>`. A name the project `package.json` declares in `devDependencies`, `dependencies`, `optionalDependencies` or `peerDependencies` is the adopter's choice and is never installed by a range, so npm never moves it to `devDependencies`; when its locked version is outside the range, `init` and `update` print a `keep` note at plan time that names the version, the range and the `npm install -D` command that moves it, except for TypeScript (§1.5). An undeclared version the lock holds inside the range is installed at that version. An undeclared version outside it is transitive, so the range is installed and npm nests the old version under its dependent. A package published in lockstep with another, `@vitest/coverage-v8` with `vitest`, is installed at the version that other one holds after the run, inside its own range or not, and at its range when that one is installed at its range. A union part with no lock entry is installed at its range, and a tool part or a bare name always at its spec, so a tool replace still moves. The plan `init` prints and the `effect npm install` line `update` prints MUST show the specs that run.
3. Update MUST write them only through `npm install --save-dev --save-exact=false --save-prefix=~`; a conflict on one runs no npm.
4. A dev dependency the binary no longer ships MUST be reported as `no longer shipped` with the `npm uninstall` command, never uninstalled; its record is dropped.
5. TypeScript MUST be planned as if none were installed, so it stays shipped as add-only and a present TypeScript, the tool's or the user's, is left with no `keep` note.

### 2. Skill folders

1. Each `skills-lock.json` entry is a tool part inside a seed file. The install is due when an entry update writes changes its pin, or a shipped entry's folder is missing; a kept removal never makes it due.
2. Before an install or prune, each folder MUST be judged twice, at the `<folder>` that `skills@1.9.1` `sanitizeName` gives the lock key: against the lock update writes, for whether the install restores it, and against the current lock, for whether the user edited it. A restored `.agents/skills/<folder>` the current lock reads as modified, or a real folder or a link elsewhere at `.claude/skills/<folder>` where the install puts a link, is `conflict edited folder:<path>`, taken only by `--force=<path>`.
3. Update MUST read only the lock version that the supported installer writes, with the hash of `skills@1.9.1`. Another version MUST be refused.
4. A retired entry leaves the lock, and its folder and link are pruned. A folder that becomes empty by a prune MUST be removed.

## Do's and Don'ts

### Do's

1. **DO** route every install through the effect runner, never a direct file write. (Decision 1)
2. **DO** judge a folder against the lock before any effect replaces it. (Decision 2)

### Don'ts

1. **DON'T** uninstall a dev dependency the binary stopped shipping. (Decision 1)
2. **DON'T** let the installer replace a folder the user edited without `--force=<folder>`. (Decision 2)
3. **DON'T** decide which folders the install restores from the current lock when update writes another. (Decision 2)
4. **DON'T** let a ranged union install move a version `package-lock.json` holds inside the range, or any version of a name the project `package.json` declares. (Decision 1)
5. **DON'T** migrate a lock of another version. (Decision 2)

## Consequences

**Positive:**

1. **npm and the installer stay the writers:** update never forks their output format.
2. **Edited skills survive:** a folder the user changed blocks the install that would revert it.
3. **Locked versions hold:** adopting a repo that locks `vite` only as the peer of `vitest` adds it at the locked version, not the newest one, and a declared `vite` outside the range stays with a note.

**Negative:**

1. **Network on install:** an update that installs reaches npm and the skill sources.
2. **The hash is borrowed:** a change to how `skills@1.9.1` hashes needs a matching change here.
3. **No migration:** a project with an older lock runs the supported installer first.

**Risks:**

1. **An unreadable file inside a skill folder.** The installer's hash throws where update's skips the file, so the folder may read as synced. **Mitigation:** review of the hash against the pinned installer when the pin moves.

## Compliance and Enforcement

**Not built yet:** the refusal of another lock version. The Story `no-old-releases` builds it. Until then, update also reads a version 1 lock as `skills@1.9.1` migrates it, and its legacy hash sorts paths in the locale that `LC_ALL`, `LC_MESSAGES` or `LANG` sets.

**Not built yet:** the removal of a folder that a prune leaves empty. The Story `setup-owns-what-it-wrote` builds it. Until then, an empty `.agents/skills` stays.

1. **Tests:** `devdeps.test.ts`, `semver-range.test.ts`, the install cases in `apply.test.ts`, `vitest-versions.test.ts`, the vite cases in `init-existing.test.ts`, `skill-install.test.ts`, `skill-folder.test.ts`, and the dev dependency and skills cases in `update-command-*.test.ts`.
2. **Build plan:** `locale-parity` runs `scripts/locale-parity.ts` against the compiled binary, as long as update reads the legacy hash.
3. **Review:** no rule reads this ADR.

**Exceptions:** raise a separate ADR; human approval required.

## References

- [ARCH-006 The Update Manifest](./ARCH-006-update-manifest.md)
- [ARCH-009 What Force and Keep Take](./ARCH-009-what-force-and-keep-take.md)
- [ARCH-012 Update Apply Order](./ARCH-012-update-apply-order.md)
- [npm install](https://docs.npmjs.com/cli/commands/npm-install)
