# U7a history scan (before the public push of feat/monorepo-scaffold)

Run 2026-12-18 by the U7a session. Read-only; no history rewritten.

## Tool

- gitleaks 8.30.1 (brew, installed with operator approval 2026-12-18), `--redact=100`, three runs, all `no leaks found`, exit 0:
  - `gitleaks git --log-opts="--all"`: 1583 commits (the non-merge commits with a diff; merges skipped by git log -p), log `scratchpad/u7/gitleaks-all.log`.
  - `gitleaks git --log-opts="--all -m"`: 2038 commits including merge diffs against each parent, 99.7 MB, log `scratchpad/u7/gitleaks-all-m.log`.
  - `gitleaks dir` on `git archive feat/monorepo-scaffold`: 9.3 MB, log `scratchpad/u7/gitleaks-head.log`.
- Scripted scan (before gitleaks; non-merge diffs): `scratchpad/u7/history-scan.mjs` over `git log -p --all` (2037 commits, 1,057,280 diff lines; 2033 commits reachable from feat/monorepo-scaffold). Added lines only. Values masked at match time; JSON in `scratchpad/u7/history-scan.json`, classifier `scratchpad/u7/classify.mjs`.

## Patterns and hits

| pattern | regex | hits | verdict |
|---|---|---|---|
| private-key-header | `-----BEGIN [A-Z ]*PRIVATE KEY-----` | 0 | |
| pem-begin | `-----BEGIN [A-Z ]+-----` | 0 | |
| github-token | `\b(ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}` | 0 | |
| github-pat | `\bgithub_pat_[A-Za-z0-9_]{20,}` | 0 | |
| anthropic-key | `\bsk-ant-[A-Za-z0-9_-]{10,}` | 1 | false positive: c02a321ae4 `.audit/u5c2-d1-span-parents.sh`, `ANTHROPIC_API_KEY=sk-a…(22 chars)` holding a placeholder word, sent to a fake API on 127.0.0.1 (real keys ~100 chars) |
| openai-style-key | `\bsk-(?!ant-)[A-Za-z0-9_-]{20,}` | 0 | |
| aws-access-key | `\b(AKIA|ASIA)[0-9A-Z]{16}\b` | 0 | |
| slack-token | `\bxox[bpas]-[A-Za-z0-9-]{10,}` | 0 | |
| password-assign | `password\s*[=:]\s*['"]?[^\s'"]{4,}` | 0 | |
| token-assign | `\btoken\s*[=:]\s*['"]?[^\s'"$({]{8,}` | 45 | false positives: all are code identifiers (`token: string` parameters, `token: fields.token`, lock-holder test tokens in packages/slots, selector grammar, argv parsers, one ADR prose line about the `NPM_TOKEN` secret name with no value) |
| .env files ever added | path `(^|/)\.env(\.|$)` | 0 | |

Secrets found: 0 (gitleaks: 0 in all three runs; scripted scan: 46 matches, all false positives).

## What becomes public that the operator may not want there (no values)

| item | where | count |
|---|---|---|
| author/committer email `@gmail.com` | commits | 3775 author+committer fields |
| `@github.com` (Claude co-author trailers and GitHub noreply) | commits | 152 |
| local hostnames as email domains: `@Hans-MBP-2.fritz.box`, `@Hans-MacBook-Pro-2.fritz.box`, `@Hans-MacBook-Pro-2.local`, `@Mac.fritz.box`, `@t` | commits (unset user.email on some machines) | 27 + 24 + 20 + 8 + 36 fields; reveals machine names and a FRITZ!Box LAN |
| `@example.com` | test commits | 22 |
| `~` absolute paths | 9 tracked files at HEAD (6 under `.audit/`, `packages/host/src/lib/state-directory.test.ts`, `packages/eval/evals/harness/fixtures/llm-rubric-run/promptfoo.json`, `docs/architecture/subtraction-audit.md`); 59 added lines across history | username `han` |
| scratchpad paths (`/private/tmp/claude-…`, `scratchpad`) | 10 tracked files at HEAD (9 under `.audit/`); 204 added lines across history | session ids of local agent runs |
| `.audit/*-copilot-prompt.md` | untracked, not pushed | 0 |

Operator decides. Options: accept as is; or `git filter-repo --mailmap` to rewrite hostname emails before the first push (a history rewrite changes every SHA after the first affected commit, so do it only before the push, never after).
