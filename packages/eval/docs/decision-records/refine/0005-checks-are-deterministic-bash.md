---
type: decision-record
title: Checks are deterministic bash
status: accepted
---

# Checks are deterministic bash

A workflow skill cannot be evaluated end to end, but its pieces can. For now every check is deterministic; the one model judgement is the Review, guided by a rubric. Terms: [Refine glossary](../../../skills/refine/GLOSSARY.md).

## Decisions

1. **POSIX bash only** in `scripts/`, invoked `bash scripts/<x>.sh`, using git and built-ins (no `sed -i`, `realpath`, `readlink -f`), so it runs in Git Bash without admin rights.
2. **Scripts:** `preflight.sh` (fetch, read-only worktree of `origin/<base>` under `.worktrees/refine-<session>`, `core.longpaths`), `phase.sh`, `coverage.sh`, `invocable.sh`.
3. **Tests in this repo's `npm run verify`**, slow ones in `test:slow`.
4. **No LLM-as-judge evals yet.** The review rubric is the only model-graded list. Superseded by `0013-evals-may-use-an-llm-judge.md`.

## Considered options

- **Node `.ts` scripts** like the repo's other skills. Rejected: Node may be absent on Refiner laptops.
- **Model-graded transcripts.** Deferred.

## Consequences

- CRLF checkouts break bash; Project setup adds `*.sh text eol=lf`.
- An AppLocker or WDAC policy blocking `bash.exe` is unverified.
