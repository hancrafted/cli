---
title: Long pushes to GitHub
description: Why a push fails after a long pre-push gate although every check passed, and the two ways to avoid it.
type: product
---

# Long pushes to GitHub

The pool does not solve one problem that long gates cause. Git opens the SSH connection before it runs the pre-push hook. If the hook runs for a long time, the connection is idle, and GitHub closes it. The push then fails although the checks passed.

The table shows how long an idle SSH connection to GitHub survived on 25 December 2026, with one connection for each time:

| Idle time | Default SSH settings | With keep-alive messages |
| --- | --- | --- |
| 300 s | survived | not tested |
| 420 s, 600 s, 720 s | closed | not tested |
| 900 s, 1800 s | closed | survived |

A single gate is well below the limit. A push that waits next to many other gates can pass it: with 10 pushes per repository, a CLI push took about 20 minutes.

Use one of these two ways to avoid the failure:

- Run `hancrafted verify push` before `git push`. The run leaves a pass stamp, so the push skips the checks for the same commit.
- Keep the connection open:

  ```bash
  git config --global core.sshCommand "ssh -o ServerAliveInterval=30 -o ServerAliveCountMax=10"
  ```

If a push already failed this way, push again. The stamp also applies then.
