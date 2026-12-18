# U7a release runbook: first public push and the first release

For the operator, run with Claude, one irreversible step at a time. Every command runs from `~/Developer/cli` on `feat/monorepo-scaffold` after the U7a merge. Set the version once:

```sh
V=$(node -e "import('./packages/cli/src/lib/version.pure.ts').then((m) => console.log(m.HANCRAFTED_VERSION))")
echo "$V"
```

Irreversible steps are marked **IRREVERSIBLE**. A public push cannot be unpublished: anyone may have cloned it, and GitHub keeps cached views and forks.

## 1. Pre-flight

```sh
git status --short                       # expect only untracked .audit/*-copilot-prompt.md
git log -1 --format=%H                   # note the commit you will push
npm run gate                             # exit 0
node packages/cli/src/main.ts update --check   # exit 0
git ls-remote origin                     # expect no output: the remote is empty
gh repo view hancrafted/cli --json visibility,isEmpty   # PUBLIC, isEmpty true
```

Read `.audit/u7a-history-scan.md` and decide on the hostname e-mails and `~` paths it lists. A history rewrite (for example `git filter-repo --mailmap`) is possible only now, before step 2.

Check before continuing: gate 0, update --check 0, remote empty, history decision taken.

Rollback: nothing has left the machine.

## 2. Push main — **IRREVERSIBLE**

```sh
git push origin feat/monorepo-scaffold:main
```

Check: `git ls-remote origin refs/heads/main` prints the commit from step 1.

Rollback: none for exposure. A wrong commit is fixed with a new commit; never force-push `main` once others may have fetched it.

## 3. Default branch

The first branch pushed to an empty repository usually becomes the default. Confirm, and set it if not:

```sh
gh repo view hancrafted/cli --json defaultBranchRef --jq .defaultBranchRef.name   # main
gh repo edit hancrafted/cli --default-branch main                                    # only if it is not
```

Rollback: `gh repo edit --default-branch <other>`.

## 4. Watch ci.yml go green

```sh
gh run list --repo hancrafted/cli --workflow ci.yml --limit 1
gh run watch --repo hancrafted/cli "$(gh run list --repo hancrafted/cli --workflow ci.yml --limit 1 --json databaseId --jq '.[0].databaseId')" --exit-status
```

`ci.yml` builds its own Linux binary from the commit (`ciBinary` in harness.config.json), so it needs no release. Expect jobs binary, static, unit, build, gate all green.

Check: exit 0. Do not tag a commit whose CI is red.

Rollback: fix forward with a new commit on `main`; the release has not started.

## 5. Repository settings

Turn these on before the first tag, so the first release is already protected:

1. **Immutable releases** (Settings → General → Releases → "Enable release immutability", or `gh api -X PUT repos/hancrafted/cli/immutable-releases`). Once a release is published, its assets and its tag can no longer be changed or deleted. This is what makes the release-hosted `.sha256` that install.sh and the adopter CI step check a guard against a replaced asset, not only against a corrupted download. Drafts stay editable, which is why release.yml creates a draft.
2. **Tag ruleset for `v*`** (Settings → Rules → Rulesets → New tag ruleset; target `refs/tags/v*`; restrict creations, updates and deletions; bypass: repository admins). Only you can create a `v*` tag, and nobody can move or delete one, so a tag cannot be re-pointed at other code after the fact.
3. **Branch ruleset for `main`** (optional now): require the `gate` check, block force pushes and deletions.
4. Actions → General → Workflow permissions: leave the default token read-only. release.yml asks for `contents: write`, `id-token: write` and `attestations: write` on its publish job only.

Check: `gh api repos/hancrafted/cli/immutable-releases` reports enabled; `gh api repos/hancrafted/cli/rulesets` lists the tag ruleset.

Rollback: each setting can be turned off again; immutability does not apply retroactively to releases already published.

## 6. Tag — **IRREVERSIBLE once pushed** (with the ruleset the tag cannot be moved)

```sh
git tag -a "v$V" -m "hancrafted $V" "$(git rev-parse origin/main)"
git show --no-patch "v$V"                # tag points at the green CI commit
git push origin "v$V"
```

Check: `git ls-remote origin "refs/tags/v$V"`.

Rollback: before step 8 the tag can be deleted (`git push origin --delete "v$V"`, admin bypass of the ruleset) and recreated after a fix. After step 8 with immutable releases on, the tag is locked: ship the fix as the next patch version.

## 7. Watch release.yml

```sh
gh run watch --repo hancrafted/cli "$(gh run list --repo hancrafted/cli --workflow release.yml --limit 1 --json databaseId --jq '.[0].databaseId')" --exit-status
```

Expect: verify (tag equals `v` + HANCRAFTED_VERSION, then the gate), build-linux and build-darwin (each smoke-runs `--version` and writes its `.sha256`), publish (sums re-checked, attestations, draft release).

If verify fails on the tag check, the tag does not match the version constant: delete the tag (step 6 rollback), fix, retag.

Check: `gh release view "v$V" --repo hancrafted/cli --json isDraft,assets --jq '.isDraft, [.assets[].name]'` → `true` and the five assets: `hancrafted-darwin-arm64`, `hancrafted-darwin-arm64.sha256`, `hancrafted-linux-x64`, `hancrafted-linux-x64.sha256`, `install.sh`.

Rollback: delete the draft (`gh release delete "v$V" --repo hancrafted/cli --yes`, which keeps the tag) and rerun the workflow (`gh run rerun <id>`).

## 8. Publish the draft — **IRREVERSIBLE** with immutable releases on

Inspect first, from a scratch folder:

```sh
cd "$(mktemp -d)"
gh release download "v$V" --repo hancrafted/cli
shasum -a 256 -c hancrafted-darwin-arm64.sha256 hancrafted-linux-x64.sha256
gh attestation verify hancrafted-darwin-arm64 --repo hancrafted/cli
gh attestation verify hancrafted-linux-x64 --repo hancrafted/cli
```

Then:

```sh
gh release edit "v$V" --repo hancrafted/cli --draft=false --latest
gh release verify "v$V" --repo hancrafted/cli     # reports an immutable release
```

Rollback: none for the published assets once immutable. Ship the next patch version.

## 9. Verify from a clean shell

```sh
env -i HOME="$(mktemp -d)" PATH=/usr/bin:/bin sh -c 'curl -fsSL https://github.com/hancrafted/cli/releases/latest/download/install.sh | sh && "$HOME/.local/bin/hancrafted" --version'
cd "$(mktemp -d)" && curl -fsSLO "https://github.com/hancrafted/cli/releases/download/v$V/hancrafted-darwin-arm64" && gh attestation verify hancrafted-darwin-arm64 --repo hancrafted/cli && gh release verify-asset "v$V" hancrafted-darwin-arm64 --repo hancrafted/cli
```

Expect: the install prints `$V` and the PATH line; both verifications pass.

Scratch adopter CI: in a scratch repository you own, `hancrafted init --yes` with github-ci, push it to a throwaway GitHub repository, and watch its CI: the "Install hancrafted" step downloads `hancrafted-linux-x64`, checks it against `hancrafted-linux-x64.sha256`, and installs. Delete the throwaway repository afterwards.

Rollback: install.sh changes only `~/.local/bin/hancrafted`; remove that file.

## 10. Rollback summary

| step | can fail | rollback | irreversible |
|---|---|---|---|
| 1 pre-flight | yes | fix locally | no |
| 2 push main | push rejected | none needed | **yes, exposure** |
| 3 default branch | wrong branch | `gh repo edit --default-branch` | no |
| 4 ci.yml | red | fix forward on main | no |
| 5 settings | misconfigured | toggle back | no |
| 6 tag | wrong commit | delete tag before publish | **yes after step 8** |
| 7 release.yml | a job fails | delete draft, fix, retag or rerun | no |
| 8 publish | wrong assets | none once immutable; next patch | **yes** |
| 9 verify | install fails | remove `~/.local/bin/hancrafted`; investigate; next patch | no |
