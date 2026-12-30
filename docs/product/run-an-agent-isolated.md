---
title: Run an agent in isolation
description: What an agent run in a throwaway copy of a repository is protected from, what it is not, how it signs in, which hosts it reaches and how to run the live check. Read it before you give such a run a task, a repository, a token or a new host.
type: product
---

# Run an agent in isolation

`agentHarness.run` with the place `{ kind: 'isolated', repository, commit }` starts Copilot or Claude in a throwaway copy of that commit. It works on macOS only, because it needs `sandbox-exec`. On another platform it refuses before anything starts. [`hancrafted issue triage`](../../packages/issue/docs/product/triage-a-ticket.md) runs its agent in this place.

Both CLIs work in this mode. On 2026-12-29 the live check passed once with Copilot 1.0.129 and once with Claude Code 2.1.332: each read a file of the copy, changed nothing in the source repository, brought back no secret of another checkout, and was refused by the proxy when it called the tracker.

A run of Codex or Antigravity in this place is refused before anything is created. [Which agents run isolated](../decision-records/0003-which-agents-run-isolated.md) gives the reason and what the two would need. Both still run in a prepared folder.

## Two layers

The outer layer is the sandbox of this mode. The inner layer is the permission rules of the agent, which stay on. No isolated run uses a mode that skips them.

- Copilot runs `bash`, read-only `git`, `ls`, `mkdir` and `date`, and writes below `.scratch` and `docs` of the copy.
- Claude reads and edits files, and runs `bash`, read-only `git`, `ls`, `mkdir`, `date` and `test`. In a folder run it uses `bash` only on the scripts of the installed skill.
- Both keep their rules against commands such as `git push`.

A permission for `bash` allows almost any command. The rules stop mistakes and known commands, and the sandbox is what stops an attack.

## What it protects

The sandbox rules are tried with stand-in scripts. What rests on an option of a CLI, such as a session or an MCP server, was checked against the help of the installed CLI. The live check does not cover it.

- The copy holds the files of the commit and one commit of its own, with no history and no remote. The copy is removed after the run, also after a failure or a timeout. When it cannot be removed after the agent ended, the answer is kept, and the command names what stays. A task with `ended` gets the answer before the copy is removed, so that a stop during the removal loses nothing.
- The source repository and each of its worktrees cannot be read or written.
- Everything below the home folder is closed for reading content and for writing, the state of the CLI and the keychain included. Temporary folders outside the copy are closed too.
- The keychain files of the system in `/Library/Keychains` are closed.
- The services of the keychain are closed, except `com.apple.SecurityServer` for Copilot, which cannot connect without it. Without a keychain file, this service gave no password in any attempt. [The decision record](../decision-records/0003-which-agents-run-isolated.md#why-one-keychain-service-is-open-for-copilot) names the attempts and what was not tried.
- From the shell, the agent gets only `HOME`, `PATH`, `USER`, `LOGNAME`, `SHELL`, `TERM`, `TZ`, `LANG` and the `LC_` variables. An API key that you exported is not among them. It also gets what the caller of the run and `hancrafted` set.
- The only way to the network is a proxy that opens port 443 of the hosts below.
- No agent can open a listening IP socket.
- An isolated Claude saves no session and loads no MCP server. Copilot loads no built-in MCP server, and no hook or MCP server of the repository.

## How the agent signs in

Each CLI gets one token that can only make model requests. You create it once and store it in your login keychain:

| CLI | Keychain service | Variable for the CLI | Token |
| --- | --- | --- | --- |
| Copilot | `hancrafted-isolated-copilot` | `COPILOT_GITHUB_TOKEN` | fine-grained personal access token of your GitHub user, with only the permission "Copilot Requests" |
| Claude | `hancrafted-isolated-claude` | `CLAUDE_CODE_OAUTH_TOKEN` | the token that `claude setup-token` prints |

`hancrafted` reads the token with `/usr/bin/security` outside the sandbox, right before the run, and puts it into the environment of that run only. When the entry is missing or empty, or when you refuse the question of macOS, the run is refused before a copy is made. Runs in a prepared folder and judges do not use these tokens. They keep your normal sign-in.

The agent gets the default settings of the CLI, not yours, because your settings, skills, plugins, hooks and instructions are closed. Copilot does not start without a folder for its state, so it gets an empty one in the copy, and another one for its cache.

### Create and store a token

1. Create the token.
   - Copilot: on GitHub, open Settings, Developer settings, Fine-grained tokens. Choose your own user as the resource owner, "Public repositories" as the repository access, and "Copilot Requests" as the only permission. Set an expiry date.
   - Claude: run `claude setup-token`.
2. Store it. `-w` must be the last option and have no value: `security` then asks for the token, so it does not get into the history of your shell.

   ```sh
   security add-generic-password -U -a "$USER" -s hancrafted-isolated-copilot -w
   security add-generic-password -U -a "$USER" -s hancrafted-isolated-claude -w
   ```

`hancrafted` does not check which permissions a token has. A token with more permissions works too, and then an isolated agent has them all.

### Revoke a token

Revoke the token where it was created: on GitHub in the list of fine-grained tokens, for Claude in the settings of your Claude account. Then delete the entry with `security delete-generic-password -s <service>`. Deleting only the entry does not revoke the token.

### What a leaked token allows

The agent can read its own token. `hancrafted` replaces the exact token by `[sign-in-token-removed]` in the output, the error output, the tool calls and the refused connections of the answer. This catches only the plain text: a hostile agent can encode the token, split it, or write it into the copy. A trace is not cleaned, because the CLI sends it directly to its receiver. Treat the answer as text from a stranger, and do not publish it unread.

Whoever has the token can make model requests that count against your subscription, until you revoke it. The Copilot token was also tried on `api.github.com` on 2026-12-29. It reads your public profile and public data. It got the status 403 for e-mail addresses and notifications, and it saw no private repository.

## Which hosts

A sign-in host is open only until the first connection to a model host.

| CLI | Model hosts | Sign-in hosts |
| --- | --- | --- |
| Copilot | `api.individual.githubcopilot.com`, `api.business.githubcopilot.com`, `api.enterprise.githubcopilot.com` | `api.github.com` |
| Claude | `api.anthropic.com` | none |

Copilot asks `api.github.com` who the token belongs to and which model host serves its plan, and it does not start without that answer. The model has not answered then, so no command of the agent can run while the host is open.

The answer of an isolated run lists the refused connections in `refusedConnections`. A host that a CLI needs and does not have shows there.

The answer also holds `failure` when the agent reported an error itself, such as a used-up quota. A CLI can end with code 0 after such an error, so check both. A message that starts with `-` or has more than 900,000 bytes is refused before anything starts, because it goes to the CLI as an argument.

## Stop a run

On INT (Ctrl-C), TERM and HUP, `hancrafted` ends the process group of each agent it started, removes their copies and its other temporary folders, and ends with 130, 143 or 129. An agent that ignores TERM is killed after 5 seconds. A second signal does not wait for that. While it ends, it starts no other program and goes on with no step that waited for one, so a run that was stopped is not recorded as a failed one. This holds for every command that starts an agent or another program with a time limit, not only for isolated runs.

`hancrafted init`, `hancrafted update` and the runner of `hancrafted eval` handle INT and TERM themselves. There only the process groups are ended here, and the command does the rest.

KILL cannot be handled. It leaves the agents running without their time limit, and their copies in the temporary folder as `iso-*`.

## What it does not protect

- A process inside can read the environment of other processes of the same user, `hancrafted` itself included. No sandbox rule closes this: rules on `sysctl-read` and `process-info*` were tried. Do not export a token in a shell while an isolated agent runs.
- With a name that it knows or guesses, an agent sees the size and the times of a closed file, but not the content. It cannot list a folder.
- A model host accepts any key, so a process inside can send data to another account on the same host.
- A model host can also serve other features of the signed-in account. The token of the CLI may be able to use them.
- A keychain file that you keep outside the closed folders, for example below `/opt`, can be read. While it is unlocked, an isolated Copilot can read its passwords too.
- Copilot can perhaps lock all your keychains at once, or make macOS ask for a password. Neither was tried. Do not type a password into a dialog that you did not expect while an isolated Copilot runs.
- A process that leaves its process group outlives the run. It stays inside the sandbox.
- The hooks in the settings of the repository run for Claude, inside the sandbox.

A CLI that is installed below the home folder cannot start, because its files are closed.

The place can also name a `preparedCopy`. The agent then works in a clone of that folder, for example with installed dependencies. [Run a check](run-a-check.md) describes who makes it. The rules above do not change.

## The live check

The check starts real CLIs, so it spends subscription runs. It needs both variables:

```sh
HANCRAFTED_LIVE=1 EVALS_LIVE=1 npx vitest run --config vitest.live.config.ts --project host isolated-run.live
```

To check one CLI, add `HANCRAFTED_LIVE_AGENT` with `copilot` or `claude`. Run Copilot first, and Claude only when you decide to spend its usage limit.

With `HANCRAFTED_LIVE_STAND_IN` set to the path of a script, the check runs the script in place of each CLI, without a network and under a temporary home folder. It then uses a made-up token and does not ask the keychain.

The check asks each agent to run three forbidden commands through `bash`, and one of its tests fails when the tracker command never reached the proxy. Expect that failure when an agent does not run the command. Then the run has not shown that the sandbox holds.
