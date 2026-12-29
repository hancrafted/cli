---
title: Run an agent in isolation
description: What an agent run in a throwaway copy of a repository is protected from, what it is not, which hosts it reaches and how to run the live check. Read it before you give such a run a task, a repository or a new host.
type: product
---

# Run an agent in isolation

`agentHarness.run` with the place `{ kind: 'isolated', repository, commit }` starts Copilot or Claude in a throwaway copy of that commit. It works on macOS only, because it needs `sandbox-exec`. On another platform it refuses before anything starts. No command of `hancrafted` uses this place yet.

A run of Codex or Antigravity in this place is refused before anything is created. [Which agents run isolated](../decision-records/0003-which-agents-run-isolated.md) gives the reason and what the two would need. Both still run in a prepared folder.

## Two layers

The outer layer is the sandbox of this mode. The inner layer is the permission rules of the agent, which stay on. No isolated run uses a mode that skips them.

- Copilot runs `bash`, read-only `git`, `ls`, `mkdir` and `date`, and writes below `.scratch` and `docs` of the copy.
- Claude reads and edits files, and runs `bash`, read-only `git`, `ls`, `mkdir`, `date` and `test`. In a folder run it uses `bash` only on the scripts of the installed skill.
- Both keep their rules against commands such as `git push`.

A permission for `bash` allows almost any command. The rules stop mistakes and known commands, and the sandbox is what stops an attack.

## What it protects

The sandbox rules are tried with stand-in scripts. What rests on an option of a CLI, such as a session or an MCP server, was checked against the help of the installed CLI and was not tried with a real agent.

- The copy holds the files of the commit and one commit of its own, with no history and no remote. The copy is removed after the run, also after a failure or a timeout.
- The source repository and each of its worktrees cannot be read or written.
- The folders below the home folder are closed, except the state of the CLI that runs. Temporary folders outside the copy are closed too.
- The environment holds no tracker token, no SSH agent and no `GIT_` variable.
- The only way to the network is a proxy that opens port 443 of the hosts below.
- No agent can open a listening IP socket.
- An isolated Claude saves no session and loads no MCP server. Copilot loads no built-in MCP server, and no hook or MCP server of the repository.

## Which hosts

A sign-in host is open only until the first connection to a model host.

| CLI | Model hosts | Sign-in hosts |
| --- | --- | --- |
| Copilot | `api.individual.githubcopilot.com`, `api.business.githubcopilot.com`, `api.enterprise.githubcopilot.com` | `api.github.com` |
| Claude | `api.anthropic.com` | `platform.claude.com` |

The answer of an isolated run lists the refused connections in `refusedConnections`. A host that a CLI needs and does not have shows there.

## What it does not protect

- A process inside can read the environment of other processes of the same user. Do not export a tracker token in a shell while an isolated agent runs.
- Both can ask the keychain, which can hold a tracker token. There is no route to the tracker from the sandbox.
- A model host accepts any key, so a process inside can send data to another account on the same host.
- A model host can also serve other features of the signed-in account. The credential of the CLI can use them.
- The saved sessions and other state of the CLI can be overwritten.
- A process that leaves its process group outlives the run. It stays inside the sandbox.
- No option was found for Copilot that skips the user's own hooks, plugins or MCP servers, so expect that it loads them.
- The hooks in the settings of the repository run for Claude, inside the sandbox.

A CLI that is installed below the home folder cannot start, because its files are closed.

## The live check

The check starts real CLIs, so it spends subscription runs. It needs both variables:

```sh
HANCRAFTED_LIVE=1 EVALS_LIVE=1 npx vitest run --config vitest.live.config.ts --project host isolated-run.live
```

To check one CLI, add `HANCRAFTED_LIVE_AGENT` with `copilot` or `claude`. Run Copilot first, and Claude only when you decide to spend its usage limit.

With `HANCRAFTED_LIVE_STAND_IN` set to the path of a script, the check runs the script in place of each CLI, without a network and under a temporary home folder.

The check asks each agent to run three forbidden commands through `bash`, and one of its tests fails when the tracker command never reached the proxy. Expect that failure when an agent does not run the command. Then the run has not shown that the sandbox holds.
