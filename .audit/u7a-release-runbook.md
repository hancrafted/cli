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
git ls-remote origin                     # expect exactly: 480edf3a19ebc9170499b55de1035ea0dcf55251 HEAD and refs/heads/main
git fetch origin main && git ls-tree -r origin/main | wc -l   # 0: the GitHub "Initial commit" holds no file
git merge-base --is-ancestor origin/main feat/monorepo-scaffold || echo 'unrelated: expected, step 2 replaces it with a lease'
```

The operator decided on the history scan: rewrite it (step 1b).

As of 2026-12-18 10:52 the remote is not empty: creating the repository on GitHub made `main` = `480edf3a` "Initial commit", with no files and no common history with `feat/monorepo-scaffold`. A plain push is rejected as non-fast-forward; step 2 replaces it with a lease-guarded force-push (operator decision).

Check before continuing: gate 0, update --check 0, remote `main` is exactly `480edf3a` with 0 files.

Rollback: nothing has left the machine.

## 1b. Rewrite the history (operator decision 2026-12-18)

Run this last, right before step 2, once every open unit branch (U6s at the time of writing) has merged into `feat/monorepo-scaffold`: a branch still on the old history would bring it back when merged. The script reads this repository, writes the rewrite into a new folder, and changes nothing here. It maps every author and committer except GitHub and dependabot to `hancrafted <241280311+hancrafted@users.noreply.github.com>`, drops every `Co-authored-by` trailer naming Claude or Copilot and every "Generated with Claude" line, and turns the home folder path into `~` in every file and message. The copyright holder in the LICENSE files stays.

```sh
R="$(mktemp -d)/rewrite"
.audit/u7a-rewrite-history.sh "$PWD" feat/monorepo-scaffold "$R"   # exit 0, all seven counts 0
(cd "$R" && npm ci && npm run gate)                                  # exit 0
gitleaks git --redact=100 "$R"                                       # no leaks found
git branch "backup/pre-rewrite-$(date +%Y%m%d)" feat/monorepo-scaffold
git fetch "$R" feat/monorepo-scaffold && git reset --hard FETCH_HEAD   # in this checkout, on feat/monorepo-scaffold, tree clean
cp "$R/.git/filter-repo/commit-map" .audit/history-rewrite-map.txt
git add .audit/history-rewrite-map.txt && git commit -m "docs(audit): map each commit before the history rewrite to its new id"
git config user.name hancrafted                                       # this repository only, so later commits keep the public identity
git config user.email 241280311+hancrafted@users.noreply.github.com
npm run gate
```

The audit notes name commits by their old ids; `.audit/history-rewrite-map.txt` maps each old id to the new one. Every other local branch still holds the old history: never push one, and rebase one before merging it, with `git rebase --onto <new id of its base> <old base> <branch>`.

Check: the script's seven counts are 0, the gate passes on the rewrite and after the reset, gitleaks finds nothing, `git log --format='%an <%ae>' | sort -u` lists only hancrafted, GitHub and dependabot.

Rollback: `git reset --hard backup/pre-rewrite-<date>` restores the old branch; nothing has left the machine.

## 2. Push main — **IRREVERSIBLE**

Operator decision (2026-12-18): replace the empty `Initial commit` with a force-push guarded by a lease, so the push fails if `main` holds anything but `480edf3a`:

```sh
git push --force-with-lease=main:480edf3a19ebc9170499b55de1035ea0dcf55251 origin feat/monorepo-scaffold:main
```

This is a force-push to a public branch, safe only because `480edf3a` has no files and nobody builds on it. If the lease fails, stop: someone changed `main`; go back to step 1.

Check: `git ls-remote origin refs/heads/main` prints the commit from step 1.

Rollback: none for exposure. A wrong commit is fixed with a new commit; never force-push `main` again once others may have fetched it.

## 3. Default branch

The first branch pushed to an empty repository usually becomes the default. Confirm, and set it if not:

```sh
gh repo view hancrafted/cli --json defaultBranchRef --jq .defaultBranchRef.name   # main
gh repo edit hancrafted/cli --default-branch main                                    # only if it is not
```

Rollback: `gh repo edit --default-branch <other>`.

## 4. Watch ci.yml go green

```sh
SHA=$(git rev-parse origin/main)
gh run list --repo hancrafted/cli --workflow ci.yml --commit "$SHA"      # wait until the run for this commit is listed
gh run watch --repo hancrafted/cli "$(gh run list --repo hancrafted/cli --workflow ci.yml --commit "$SHA" --json databaseId --jq '.[0].databaseId')" --exit-status
```

`ci.yml` builds its own Linux binary from the commit (`ciBinary` in harness.config.json), so it needs no release. Expect jobs binary, static, unit, build, gate all green.

Check: exit 0. Do not tag a commit whose CI is red.

Rollback: fix forward with a new commit on `main`; the release has not started.

## 5. Repository settings

Turn these on before the first tag, so the first release is already protected:

1. **Immutable releases** (Settings → General → Releases → "Enable release immutability", or `gh api -X PUT repos/hancrafted/cli/immutable-releases`). Once a release is published, its assets and its tag can no longer be changed or deleted. The release-hosted `.sha256` that install.sh and the adopter CI step check guards against a truncated or corrupted download on its own; only with immutable releases on does it also guard against a replaced asset, since a replaced asset would come with a replaced sum. It is off today (`gh api repos/hancrafted/cli/immutable-releases` → `{"enabled":false}`). Two windows stay open even then: the time a release is a draft, and a compromised account that publishes; attestations (`gh attestation verify`) are the check for those. Drafts stay editable, which is why release.yml creates a draft.
2. **Tag ruleset for `v*`** (Settings → Rules → Rulesets → New tag ruleset; target `refs/tags/v*`; restrict creations, updates and deletions; bypass: repository admins). Only you can create a `v*` tag, and nobody can move or delete one, so a tag cannot be re-pointed at other code after the fact.
3. **Branch ruleset for `main`**: block force pushes and deletions. Turn it on only now, after step 2, since step 2 is a force-push. Do not require the `gate` check yet: pushes go straight to `main`, so a required check would refuse every push; add it with an admin bypass once changes go through pull requests.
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
SHA=$(git rev-parse "v$V^{commit}")
gh run list --repo hancrafted/cli --workflow release.yml --commit "$SHA"   # wait until the run for the tag is listed
gh run watch --repo hancrafted/cli "$(gh run list --repo hancrafted/cli --workflow release.yml --commit "$SHA" --json databaseId --jq '.[0].databaseId')" --exit-status
```

Expect: verify (tag equals `v` + HANCRAFTED_VERSION, the tagged commit is on `main`, then the gate), build-linux and build-darwin (each smoke-runs `--version` and writes its `.sha256`), publish (sums re-checked, attestations, draft release).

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
| 1b rewrite | a count is not 0, or the gate fails | fix the script or the tree; `git reset --hard backup/pre-rewrite-<date>` | no |
| 2 push main | rejected (remote moved past `480edf3a`, or no lease) | re-read step 1, never force without the lease | **yes, exposure** |
| 3 default branch | wrong branch | `gh repo edit --default-branch` | no |
| 4 ci.yml | red | fix forward on main | no |
| 5 settings | misconfigured | toggle back | no |
| 6 tag | wrong commit | delete tag before publish | **yes after step 8** |
| 7 release.yml | a job fails | delete draft, fix, retag or rerun | no |
| 8 publish | wrong assets | none once immutable; next patch | **yes** |
| 9 verify | install fails | remove `~/.local/bin/hancrafted`; investigate; next patch | no |
