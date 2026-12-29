---
title: Which agents run isolated, and with which protection
description: Why only Copilot and Claude can run in a throwaway copy of a repository, why their permission rules stay on, why they sign in with a limited token and not through the keychain, and what Copilot, Codex and Antigravity still need. Read it before you let another agent run isolated, open the keychain or loosen a permission.
type: technical-decision
status: accepted
---

# Which agents run isolated, and with which protection

## Context

Triage lets an agent read ticket text, and anybody can write a ticket. So the agent runs isolated: in a throwaway copy of the repository, without the tracker, its credentials or other checkouts. [Run an agent in isolation](../product/run-an-agent-isolated.md) describes this mode.

Two layers can hold back such an agent. The outer one is our sandbox: macOS enforces it on the whole process with `sandbox-exec`, and it is the same for every agent. The inner one belongs to the agent: its permission rules, and for some a sandbox of its own.

The plan was to run Claude, Copilot, Codex and Antigravity isolated. On 2026-12-29 these facts were measured without a model call:

- A sandbox of an agent cannot start inside ours. `codex sandbox` ends with `sandbox_apply: Operation not permitted`. So the shell commands of Codex and Antigravity fail, because both put their own sandbox around each command.
- Antigravity does not start without a listening port, and the sandbox cannot limit that port to this machine.
- Copilot and Claude decide by permission rules, which work inside our sandbox.

Options:

1. **Switch off the permission rules and sandboxes of all four agents.** Every agent works, but our sandbox is then the only layer. One mistake in it leaves nothing that stops an agent.
2. **Use the sandbox of each agent instead of ours.** Each has other rules for files, network and credentials, so there would be four protections to prove.
3. **Run only the agents that work with both layers on.** Chosen.

An agent also has to sign in to its model. Both CLIs normally do that through the login keychain, which holds their full sign-in and the GitHub token of `gh`. Hostile ticket text could bring such a token into an answer that is published later. Options for the sign-in:

1. **Leave the keychain open for reading.** Nothing to set up, but an agent can read each password that macOS gives it without a question.
2. **A proxy that adds the credential.** The agent never sees a token, but the proxy has to open the encrypted connection of each CLI, and that is a second protection to build and to prove.
3. **One limited token for each CLI, handed over in its environment.** The agent can read this token, but the token is made for model requests only, and it can be revoked alone. Chosen.

## Decision

1. Only Copilot and Claude run isolated. The run is refused for Codex and Antigravity before anything starts, with a message that names the reason. Both stay available for evals, which run in a prepared folder.
2. No isolated run uses a mode that skips the permission rules of an agent, such as `--dangerously-skip-permissions` or `--allow-all`.
3. Claude may run `bash` in an isolated run, as Copilot already may. Without it, an agent could not try out a check that it writes.
4. Copilot comes first and Claude second when one of them is chosen for a run.
5. The keychain is closed to an isolated agent, its file and its services. `hancrafted` reads one limited token for the CLI outside the sandbox and hands it over in the environment of that run. Without the token the run is refused; it never falls back to the normal sign-in.

## Consequences

Two layers hold back an isolated agent, but they are not equally strong. A permission for `bash` allows almost any command, so the rules stop mistakes and known commands such as `git push`, and our sandbox is what stops an attack.

An isolated agent can still leak its own token. Whoever has it can make model requests on the subscription of the Maintainer, until it is revoked.

Triage depends on two agents. When neither is available, it cannot run. Today only Claude gets as far as its model host.

## What Copilot needs

This is open. Copilot 1.0.129 cannot open an HTTPS connection without the service `com.apple.SecurityServer`, and decision 5 closes it. This was measured on 2026-12-29, with every model host closed:

- With the service closed, the connection to `api.github.com` ends during the TLS handshake. A certificate file in `SSL_CERT_FILE`, `NODE_EXTRA_CA_CERTS` or `CURL_CA_BUNDLE` does not change that.
- With only this service open, GitHub accepts the token, and Copilot goes on to the model host of its plan.
- With the service open and the keychain file closed, `security` could not read a password from a test keychain. Other uses of the service were not tried.

## What Codex and Antigravity would need

This is open and will be investigated later. For each of the two, a way has to be found that keeps two layers:

- **Codex:** a permission mode that decides by rules and starts no sandbox of its own, or one that takes over the sandbox it already runs in.
- **Antigravity:** the same, and a way to start without a port that other machines can reach.
