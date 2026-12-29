# Steps that ran once, for 0.3.0

These steps prepared the repository for its first public push and its first release. They keep their numbers from the [release playbook](../SKILL.md). The steps that ran once keep their text as a record, so they still name `feat/monorepo-scaffold`, the branch 0.3.0 was pushed from. No later release runs them.

## 1. Pre-flight of the remote

```sh
git ls-remote origin                     # expect exactly: 480edf3a19ebc9170499b55de1035ea0dcf55251 HEAD and refs/heads/main
git fetch origin main && git ls-tree -r origin/main | wc -l   # 0: the GitHub "Initial commit" holds no file
git merge-base --is-ancestor origin/main feat/monorepo-scaffold || echo 'unrelated: expected, step 2 replaces it with a lease'
```

As of 2026-12-18 10:52 the remote is not empty: creating the repository on GitHub made `main` = `480edf3a` "Initial commit", with no files and no common history with `feat/monorepo-scaffold`. A plain push is rejected as non-fast-forward; step 2 replaces it with a lease-guarded force-push (operator decision).

Check before continuing: remote `main` is exactly `480edf3a` with 0 files.

## 1b. Rewrite the history (done 2026-12-18)

The history was rewritten once, before the first public push. The audit notes name older commits by their old ids; `docs/reports/history-rewrite-map.txt` maps each old id to the new one. A local branch from before the rewrite still holds the old history: never push or merge one.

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

## 5. Repository settings

Turn these on before the first tag, so the first release is already protected:

1. **Immutable releases** (Settings → General → Releases → "Enable release immutability", or `gh api -X PUT repos/hancrafted/cli/immutable-releases`). Once a release is published, its assets and its tag can no longer be changed or deleted. The release-hosted `.sha256` that install.sh and the adopter CI step check guards against a truncated or corrupted download on its own; only with immutable releases on does it also guard against a replaced asset, since a replaced asset would come with a replaced sum. It is on since 0.3.0 (`gh api repos/hancrafted/cli/immutable-releases` → `{"enabled":true}`). Two windows stay open even then: the time a release is a draft, and a compromised account that publishes; attestations (`gh attestation verify`) are the check for those. Drafts stay editable, which is why release.yml creates a draft.
2. **Tag ruleset for `v*`** (Settings → Rules → Rulesets → New tag ruleset; target `refs/tags/v*`; restrict creations, updates and deletions; bypass: repository admins). Only you can create a `v*` tag, and nobody can move or delete one, so a tag cannot be re-pointed at other code after the fact.
3. **Branch ruleset for `main`**: block force pushes and deletions. Turn it on only now, after step 2, since step 2 is a force-push. Do not require the `gate` check yet: pushes go straight to `main`, so a required check would refuse every push; add it with an admin bypass once changes go through pull requests.
4. Actions → General → Workflow permissions: leave the default token read-only. release.yml asks for `contents: write`, `id-token: write` and `attestations: write` on its publish job only.

Check: `gh api repos/hancrafted/cli/immutable-releases` reports enabled; `gh api repos/hancrafted/cli/rulesets` lists the tag ruleset.

Rollback: each setting can be turned off again; immutability does not apply retroactively to releases already published.

## Rollback summary

| step | can fail | rollback | irreversible |
|---|---|---|---|
| 2 push main | rejected (remote moved past `480edf3a`, or no lease) | re-read step 1, never force without the lease | **yes, exposure** |
| 3 default branch | wrong branch | `gh repo edit --default-branch` | no |
| 5 settings | misconfigured | toggle back | no |
