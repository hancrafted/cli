---
name: to-mental-model
description: Restates the last message so that you understand it and know what to do next, and saves which ways of explaining worked for you. Use when a message did not land.
argument-hint: '[which message] | save'
compatibility: git and bash.
disable-model-invocation: true
metadata:
  version: '0.1.0'
  state: stateful
---

# To Mental Model

## Overview

The last message did not land. Restate it so that the user understands it and can take the next step with confidence.

## When to Use

- The user is unsure what a message means or what to do next: run Restate.
- `/to-mental-model save`, or the user says what helped or did not: run Save.
- NOT for: new research, or a question that the message did not address.

## Context

Homes this skill reads or writes:

- `docs/agents/skill-home/to-mental-model/`: the skill home, committed. It holds only `AGENTS.md`, its contract.
- `docs/agents/skill-home/to-mental-model/local/`: the user's own files, gitignored: `profile.md`, what helped this user and what did not. In a linked git worktree it is the main checkout's folder, so every worktree shares one profile.

Context protocol, identical in every stateful skill:

1. Before reading or writing a home, read its `AGENTS.md`: it is the home's contract.
2. When `AGENTS.md` is missing, setup has not run: run the skill's setup, ask its questions once and write `AGENTS.md`.
3. When reading a context file, compare its `stale_after` with today; review or refresh a stale file before relying on it.
4. When `AGENTS.md`'s `generated.by` differs from this skill's version, migrate the home.

Setup and migration are `scripts/home.sh`. Setup has no questions.

## Human gates

- After each decision put to the user: they answer it before they see the next one, since one is easier to weigh than several.
- Before Save writes: the user answers its questions, since only they know what helped.

## Starting

### 1. Open the home

Run `bash <this skill's folder>/scripts/home.sh`. It sets up whatever is missing and prints `Wrote:` for each file it created or changed, and `Profile:` with the path of the profile. Read the home's `AGENTS.md`, and the profile when it exists. When the script fails, go on without a profile and say so in one line.

_Done when:_ the script printed `Profile:`, or your reply names why it failed.

## Restate

### 2. Restate the message

Take the last message, or the one the user names. Change its form and keep its content: every fact, condition, doubt and open point stays, and exact terms, formulas, numbers and paths stay as written.

Always:

- **Plain language:** build one clear logical chain in simple words. Say what an exact term means where it first appears.
- **Named references:** give each ID or abbreviation its slug or a summary: "In Q22, where to save the profile, you chose option 2 because …".
- **Next step:** end with the one thing the user does or decides next.

When the content calls for it:

| The message …                                                    | Then                                                                                                                                    |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| asks for several decisions                                       | Split it into cohesive chunks, put one decision to the user at a time and say how many are left.                                        |
| builds on earlier decisions                                      | Restate each of them with its reason.                                                                                                   |
| explains something abstract, such as a contract, rule or concept | Give one precise example with real values or paths. Present it with a short story or analogy, and map each part of the story to it.     |
| changes something                                                | Show before and after.                                                                                                                  |
| depends on a process, workflow or procedure                      | Draw a flowchart, or use a numbered list with indentation.                                                                              |
| belongs to a project with a vocabulary, such as `GLOSSARY.md`    | Read the vocabulary (`GLOSSARY-MAP.md` names the right one of several) and use its terms.                                               |

The profile tunes this choice: for similar content, prefer the form that helped and replace the form that did not.

_Done when:_ each fact and open point of the message is in the restatement or named as still to come, each row that applies was used or replaced because of the profile, and the last line is the user's next step.

## Save

Only when the user wants to save: follow [references/save.md](references/save.md) after step 1. A run that only restates leaves that file unread.

## Verification

- [ ] Every ID and abbreviation in the restatement has a slug or a summary.
- [ ] At most one decision waits for the user.
- [ ] After a save, your reply shows the saved entry.

### 3. Learn

When a step of this skill failed and `/learnings` is available, ask "Record learnings from this run?" and on yes run `/learnings` for skill `to-mental-model`. What helped the user or did not goes into the profile through Save instead.

_Done when:_ the question was answered, or no step failed.
