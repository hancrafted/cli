---
type: failure-mode
stale_after: 2027-01-10
title: A Subagent leaves EVALS_LIVE=1 exported, so the commit gate runs a real agent CLI test
enforcer: 'check: brief rule that unsets EVALS_LIVE before every commit, and drive worktree done refuses a Subagent shell with it set'
status: proposed
---

# A Subagent leaves EVALS_LIVE=1 exported, so the commit gate runs a real agent CLI test

## Symptom

TODO: what an Operator or reviewer observes.
