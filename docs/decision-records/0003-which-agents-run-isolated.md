---
title: Which agents run isolated, and with which protection
description: Why only Copilot and Claude can run in a throwaway copy of a repository, why their permission rules stay on, why they sign in with a limited token and not through the keychain, why one keychain service is open for Copilot, how Codex and Antigravity can triage without it, and what they still need to run isolated. Read it before you let another agent run isolated, open more of the keychain or loosen a permission.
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
5. The places where macOS keeps keychain files with passwords are closed to an isolated agent: the home folder and `/Library/Keychains`. So are `/Volumes` and the temporary folders outside the copy. The services of the keychain are closed too, with one exception: Copilot reaches `com.apple.SecurityServer`, because it cannot connect without it. `hancrafted` reads one limited token for the CLI outside the sandbox and hands it over in the environment of that run. Without the token the run is refused; it never falls back to the normal sign-in.
6. Codex, Antigravity and every other agent harness can triage a ticket through the skill `triage-ticket`, without our sandbox and with writes to the ticket. The skill asks before each write, whatever step the config has. The Maintainer decided this on 2026-12-30, so that harnesses which our sandbox does not support are not left out. `hancrafted issue triage` stays the way with a sandbox.

## Consequences

Two layers hold back an isolated agent, but they are not equally strong. A permission for `bash` allows almost any command, so the rules stop mistakes and known commands such as `git push`, and our sandbox is what stops an attack.

An isolated agent can still leak its own token. Whoever has it can make model requests on the subscription of the Maintainer, until it is revoked.

For Copilot, the closed files alone keep the passwords of the keychain safe. For Claude, the closed services are a second barrier. So a change that opens a folder with a keychain file is worse for Copilot than for Claude.

`hancrafted issue triage` depends on two agents. When neither is available, it cannot run, and only the skill is left.

With the skill, ticket text meets an agent that has the rights of the user: the files, the network and the sign-in of `gh`. Nothing but the text of the skill, the permission rules of the agent harness and the yes of the user stands between an instruction in a ticket and a command. The yes protects the ticket, but not the machine, because the agent reads the ticket before it asks. No code checks the quotes, and no record is kept. Use the command for a ticket by somebody whom you do not trust.

## Why one keychain service is open for Copilot

To read a password, a process needs two things: the keychain file, which it reads itself, and the service `com.apple.SecurityServer`, which decrypts. Copilot 1.0.129 needs the same service for each HTTPS connection. With the service closed, its connection to `api.github.com` ends during the TLS handshake, and a certificate file in `SSL_CERT_FILE`, `NODE_EXTRA_CA_CERTS` or `CURL_CA_BUNDLE` does not change that.

Options:

1. **Keep the service closed.** Copilot then cannot run isolated.
2. **Open the service for every agent.** Claude does not need it.
3. **Open the service for Copilot alone, and close every folder with keychain files for both.** Chosen.

A search of the Mac of the measurement found readable keychain files outside the home folder in two places: `/Library/Keychains`, which is now closed, and `/System/Library`, which holds only the public root certificates and stays readable.

This was measured on 2026-12-29 with macOS 27.2.1, with every model host closed:

- Copilot signs in and goes on to the model host of its plan, where the proxy refuses it. Without the service it ends with "could not be validated" before that.
- Claude reaches its model host as before.
- Inside the profile of Copilot, no attempt read, changed or locked a keychain with a made-up password, although the keychain was unlocked. `packages/host/src/lib/isolation/copilot-keychain.slow.test.ts` holds the attempts. Each of them works outside the sandbox.
- An agent can create a keychain in its own copy and read it. That gives it no password of the user.

These points are open:

- **Locking.** An agent cannot lock a keychain that it names, because it cannot open the file. macOS also has a call that locks all keychains at once and names no file. It was not tried, because it would lock the real ones. It would reveal no password, but macOS would ask the user to unlock the keychain again.
- **The data protection keychain.** It holds the passwords of iCloud, among others, and has no file that the tests could stand in for. Its service `com.apple.securityd.xpc` stays closed for every agent. Reading from it was not tried.
- **A password dialog.** An agent can perhaps make macOS ask for the password of a keychain that the agent made. This was not tried.

## What Codex and Antigravity would need

This is open and will be investigated later. For each of the two, a way has to be found that keeps two layers:

- **Codex:** a permission mode that decides by rules and starts no sandbox of its own, or one that takes over the sandbox it already runs in.
- **Antigravity:** the same, and a way to start without a port that other machines can reach.
