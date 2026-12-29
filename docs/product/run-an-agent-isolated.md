---
title: Run an agent in isolation
description: What an agent run in a throwaway copy of a repository is protected from, what it is not, which hosts it reaches and how to run the live check. Read it before you give such a run a task, a repository or a new host.
type: product
---

# Run an agent in isolation

`agents.run` with the place `{ kind: 'isolated', repository, commit }` starts Claude, Copilot, Codex or Antigravity in a throwaway copy of that commit. It works on macOS only, because it needs `sandbox-exec`. On another platform it refuses before anything starts. No command of `hancrafted` uses this place yet.

## What an agent can do in it today

An isolated run has the permissions of a run in a folder, with more restrictions and none less. So an agent cannot yet work freely in the copy:

- Claude and Copilot run only the commands that their arguments allow.
- Codex and Antigravity keep their own sandbox. It cannot start inside the outer one, so their shell commands fail.

A change of this needs a decision of the Maintainer, because it turns off the permission prompts or the own sandbox of a CLI and relies on the outer sandbox alone.

## What it protects

The sandbox rules are tried with stand-in scripts. What rests on an option of a CLI, such as a session or an MCP server, was checked against the help of the installed CLI and was not tried with a real agent.

- The copy holds the files of the commit and one commit of its own, with no history and no remote. The copy is removed after the run, also after a failure or a timeout.
- The source repository and each of its worktrees cannot be read or written.
- The folders below the home folder are closed, except the state of the CLI that runs. Temporary folders outside the copy are closed too.
- The environment holds no tracker token, no SSH agent and no `GIT_` variable.
- The only way to the network is a proxy that opens port 443 of the hosts below.
- Claude, Copilot and Codex cannot open a listening IP socket.
- An isolated Claude saves no session and loads no MCP server. Copilot loads no built-in MCP server, and no hook or MCP server of the repository.

## Which hosts

A sign-in host is open only until the first connection to a model host.

| CLI | Model hosts | Sign-in hosts |
| --- | --- | --- |
| Claude | `api.anthropic.com` | `platform.claude.com` |
| Copilot | `api.individual.githubcopilot.com`, `api.business.githubcopilot.com`, `api.enterprise.githubcopilot.com` | `api.github.com` |
| Codex | `chatgpt.com` | none |
| Antigravity | `daily-cloudcode-pa.googleapis.com` | `www.googleapis.com` |

The answer of an isolated run lists the refused connections in `refusedConnections`. A host that a CLI needs and does not have shows there.

## What it does not protect

- A process inside can read the environment of other processes of the same user. Do not export a tracker token in a shell while an isolated agent runs.
- Claude, Copilot and Antigravity can ask the keychain, which can hold a tracker token. There is no route to the tracker from the sandbox.
- A model host accepts any key, so a process inside can send data to another account on the same host.
- A model host can also serve other features of the signed-in account. The credential of the CLI can use them.
- The saved sessions and other state of the CLI can be overwritten.
- A process that leaves its process group outlives the run. It stays inside the sandbox.
- Antigravity can listen, because its CLI does not start without it. What it binds to every address can be reached from another machine.
- No option was found for Copilot or Antigravity that skips the user's own hooks, plugins or MCP servers, so expect that they load them.
- The hooks in the settings of the repository run for Claude, inside the sandbox.

A CLI that is installed below the home folder cannot start, because its files are closed.

## The live check

The check starts real CLIs, so it spends subscription runs. It needs both variables:

```sh
HANCRAFTED_LIVE=1 EVALS_LIVE=1 npx vitest run --config vitest.live.config.ts --project host isolated-run.live
```

To check one CLI, add `HANCRAFTED_LIVE_AGENT` with `claude`, `copilot`, `codex` or `antigravity`. Run Copilot first, and Claude only when you decide to spend its usage limit.

With `HANCRAFTED_LIVE_STAND_IN` set to the path of a script, the check runs the script in place of each CLI, without a network and under a temporary home folder.

The check asks each agent to run three forbidden commands, and one of its tests fails when the tracker command never reached the proxy. With the permissions above, expect that failure for an agent that may not run the command. Then the run has not shown that the sandbox holds.
