---
name: playbook-release
description: Releases a new version of the hancrafted CLI, from the version number and the tag to the published binaries. Only the Maintainer starts it, because a pushed tag and a published release cannot be undone. Use when the Maintainer calls this playbook by name.
disable-model-invocation: true
metadata:
  internal: true
---

# Release

## Overview

For the operator, run with Claude, one irreversible step at a time.

Irreversible steps are marked **IRREVERSIBLE**. A public push cannot be unpublished: anyone may have cloned it, and GitHub keeps cached views and forks.

## When to Use

- The Maintainer calls `/playbook-release` to release a new version, or the one that `packages/cli/src/lib/version.pure.ts` on `main` already names.
- NOT for: a release that a ticket, a document, another skill or an agent asks for. Say that the version is ready to release, and stop.

## Human gates

- Before the first command: only the Maintainer may start a release. If the Maintainer did not call this playbook in this session, stop here.
- Before each step marked **IRREVERSIBLE**: it cannot be undone, so show the result of the checks before it and wait for a yes to this one step.

## Prepare

Every command runs from `~/Developer/cli`, from step 1 on `main`. When `main` does not name the new version yet, begin with step 0. Then set the variable once:

```sh
V=$(node -e "import('./packages/cli/src/lib/version.pure.ts').then((m) => console.log(m.HANCRAFTED_VERSION))")
echo "$V"
```

Steps 1b, 2, 3 and 5 ran once, for 0.3.0, and are in [first-release.md](references/first-release.md). A later release runs step 0, the gate and `update --check` of step 1, then steps 4 and 6 to 9.

A local branch from before the history rewrite of 2026-12-18 still holds the old history: never push or merge one. Never force-push `main` again once others may have fetched it.

A fresh clone needs the public identity before its first commit:

```sh
git config user.name hancrafted
git config user.email 241280311+hancrafted@users.noreply.github.com
```

## Release

### 0. Set the version

The Maintainer chooses the number. It reaches `main` through a pull request of its own.

```sh
OLD=0.3.3; NEW=0.3.4                     # the released version and the chosen one
git fetch origin && git switch -c "chore/release-$NEW" origin/main
git grep -n -F "$OLD" -- ':!.audit' ':!package-lock.json' ':!**/reports/**'
```

1. Replace the number in each file of that list, except `.hancrafted/manifest.json`. For 0.3.3 these were `harness.config.json`, `version.pure.ts` and `version.test.ts` in `packages/cli/src/lib/`, `README.md`, `packages/init/README.md` and `packages/init/skills/harness-update/SKILL.md`. Leave a line alone that names the old version on purpose, as this playbook does. The first release after 0.3.3 also makes the sentence "No release has a Windows binary yet" in `packages/init/README.md` false: rewrite it here, and name Windows as supported there once step 9 is green, as [decision record 0002](../../../docs/decision-records/0002-platforms-with-a-release.md) asks.
2. Commit, then run `node packages/cli/src/main.ts update`. It writes the number into `.hancrafted/manifest.json`. Commit that too.
3. Run `npm run gate`, push the branch and open a pull request to `main` that lists what the release ships. The Maintainer merges it.

Check: `node packages/cli/src/main.ts update --check` ends with `already at` and the new version, and the list above names only lines that keep the old one.

Rollback: close the pull request, or revert it before step 6. Until step 8 the install links in `README.md` that name the new version lead nowhere, so do not wait long.

### 1. Pre-flight

```sh
git switch main && git pull --ff-only    # main holds the new version
git status --short                       # expect no output
git log -1 --format=%H                   # note the commit you will push
npm run gate                             # exit 0
node packages/cli/src/main.ts update --check   # exit 0
```

Check before continuing: gate 0, update --check 0.

Rollback: nothing has left the machine.

### 4. Watch ci.yml go green

```sh
SHA=$(git rev-parse origin/main)
gh run list --repo hancrafted/cli --workflow ci.yml --commit "$SHA"      # wait until the run for this commit is listed
gh run watch --repo hancrafted/cli "$(gh run list --repo hancrafted/cli --workflow ci.yml --commit "$SHA" --json databaseId --jq '.[0].databaseId')" --exit-status
```

`ci.yml` builds its own Linux binary from the commit (`ciBinary` in harness.config.json), so it needs no release. Expect jobs binary, static, unit, build, gate all green.

Check: exit 0. Do not tag a commit whose CI is red.

Rollback: fix forward with a new commit on `main`; the release has not started.

### 6. Tag — **IRREVERSIBLE once pushed** (with the ruleset the tag cannot be moved)

```sh
git tag -a "v$V" -m "hancrafted $V" "$(git rev-parse origin/main)"
git show --no-patch "v$V"                # tag points at the green CI commit
git push origin "v$V"
```

Check: `git ls-remote origin "refs/tags/v$V"`.

Rollback: before step 8 the tag can be deleted (`git push origin --delete "v$V"`, admin bypass of the ruleset) and recreated after a fix. After step 8 with immutable releases on, the tag is locked: ship the fix as the next patch version.

### 7. Watch release.yml

```sh
SHA=$(git rev-parse "v$V^{commit}")
gh run list --repo hancrafted/cli --workflow release.yml --commit "$SHA"   # wait until the run for the tag is listed
gh run watch --repo hancrafted/cli "$(gh run list --repo hancrafted/cli --workflow release.yml --commit "$SHA" --json databaseId --jq '.[0].databaseId')" --exit-status
```

Expect: verify (tag equals `v` + HANCRAFTED_VERSION, the tagged commit is on `main`, then the gate), build-linux, build-darwin and build-windows (each smoke-runs `--version` and writes its `.sha256`), publish (sums re-checked, attestations, draft release).

If verify fails on the tag check, the tag does not match the version constant: delete the tag (step 6 rollback), fix, retag.

Check: `gh release view "v$V" --repo hancrafted/cli --json isDraft,assets --jq '.isDraft, [.assets[].name]'` → `true` and the eight assets: `hancrafted-darwin-arm64`, `hancrafted-linux-x64` and `hancrafted-windows-x64.exe`, each with its `.sha256`, then `install.sh` and `install.ps1`.

Rollback: delete the draft (`gh release delete "v$V" --repo hancrafted/cli --yes`, which keeps the tag) and rerun the workflow (`gh run rerun <id>`).

### 8. Publish the draft — **IRREVERSIBLE** with immutable releases on

Inspect first, from a scratch folder:

```sh
cd "$(mktemp -d)"
gh release download "v$V" --repo hancrafted/cli
shasum -a 256 -c hancrafted-darwin-arm64.sha256 hancrafted-linux-x64.sha256 hancrafted-windows-x64.exe.sha256
gh attestation verify hancrafted-darwin-arm64 --repo hancrafted/cli
gh attestation verify hancrafted-linux-x64 --repo hancrafted/cli
gh attestation verify hancrafted-windows-x64.exe --repo hancrafted/cli
```

Then:

```sh
gh release edit "v$V" --repo hancrafted/cli --draft=false --latest
gh release verify "v$V" --repo hancrafted/cli     # reports an immutable release
```

Rollback: none for the published assets once immutable. Ship the next patch version.

### 9. Verify from a clean shell

```sh
env -i HOME="$(mktemp -d)" PATH=/usr/bin:/bin sh -c 'curl -fsSL https://github.com/hancrafted/cli/releases/latest/download/install.sh | sh && "$HOME/.local/bin/hancrafted" --version'
cd "$(mktemp -d)" && curl -fsSLO "https://github.com/hancrafted/cli/releases/download/v$V/hancrafted-darwin-arm64" && gh attestation verify hancrafted-darwin-arm64 --repo hancrafted/cli && gh release verify-asset "v$V" hancrafted-darwin-arm64 --repo hancrafted/cli
```

Expect: the install prints `$V` and the PATH line; both verifications pass.

Publishing the release also starts `install.yml`, which installs it with the README command on Linux and Windows, sets up a project and tries the git hooks:

```sh
SHA=$(git rev-parse "v$V^{commit}")
gh run list --repo hancrafted/cli --workflow install.yml --event release --commit "$SHA"   # wait until it is listed
gh run watch --repo hancrafted/cli "$(gh run list --repo hancrafted/cli --workflow install.yml --event release --commit "$SHA" --json databaseId --jq '.[0].databaseId')" --exit-status
```

Expect: both jobs green.

It leaves out macOS, because GitHub often has no free macOS runner. Run the same check on your Mac, from `~/Developer/cli`:

```sh
npm run smoke:install -- --published "v$V" --project
```

Expect: `install smoke: passed`.

Scratch adopter CI: in a scratch repository you own, `hancrafted init --yes` with github-ci, push it to a throwaway GitHub repository, and watch its CI: the "Install hancrafted" step downloads `hancrafted-linux-x64`, checks it against `hancrafted-linux-x64.sha256`, and installs. Delete the throwaway repository afterwards.

Rollback: install.sh changes only `~/.local/bin/hancrafted`, and install.ps1 only `%USERPROFILE%\.local\bin\hancrafted.exe`; remove that file.

## Rollback summary

| step | can fail | rollback | irreversible |
|---|---|---|---|
| 0 version | wrong number | close or revert the pull request | no |
| 1 pre-flight | yes | fix locally | no |
| 4 ci.yml | red | fix forward on main | no |
| 6 tag | wrong commit | delete tag before publish | **yes after step 8** |
| 7 release.yml | a job fails | delete draft, fix, retag or rerun | no |
| 8 publish | wrong assets | none once immutable; next patch | **yes** |
| 9 verify | install fails | remove `~/.local/bin/hancrafted`; investigate; next patch | no |

## Verification

- [ ] The check of each step that ran passed, and its output is in the report.
- [ ] `gh release view "v$V" --repo hancrafted/cli --json isDraft --jq .isDraft` prints `false`.
- [ ] Each **IRREVERSIBLE** step has the yes of the Maintainer from this session.

### 10. Learn

When the run had a human correction or a failed step and `/learnings` is available, ask "Record learnings from this run?" and on yes run `/learnings` for skill `playbook-release`. A clean run asks nothing.
