---
name: sample-skill
description: Gives the tests of the eval harness a small skill to install. It is never published. Use when a test needs any valid skill in a workspace.
metadata:
  version: '0.1.0'
---

# Sample skill

## Overview

This skill does nothing for a user. The smoke suite of the eval harness installs it, so that a test can see that the agent received a skill.

## When to Use

- A test needs a skill that passes the checks for skills.
- NOT for: work in a real repository.

## Reply

### 1. Say what you read

Read the note in the workspace, whose form is in [references/note-format.md](references/note-format.md), and repeat it.

_Done when:_ the reply holds the text of the note.

## Verification

- [ ] The reply holds the text of the note.

### 2. Learn

Skip this step: the sample skill records nothing.
