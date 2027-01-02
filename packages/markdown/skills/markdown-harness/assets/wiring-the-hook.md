# Wiring the freshness hook into Claude Code

Reference for the `Wire the freshness hook on its own, on Claude Code` row of `SKILL.md`.

A rule's `staleInstruction` sentence is only ever heard by something that asks. This hook asks, once per
file the agent opens: after every `Read`, it runs `hancrafted markdown assess` on that path, and when the file is
past its `stale_after` it puts the Operator's own sentence in front of the agent alongside the file.

It is an optional, host-specific layer. Its absence leaves the floor intact — a document carries
`stale_after` in plain sight, and any reader can see it without this hook, without Claude Code, and
whatever the body of the document claims about itself.

## Installing it

**1. Put the `hancrafted` binary on the `PATH`** of the shell Claude Code starts hooks in. The hook
is the binary itself, `hancrafted markdown assess --hook`; there is no script to install and no skill
path to match. Check it with `command -v hancrafted` from the repository root.

**2. Add the hook** to `.claude/settings.json` at the repository root. That is the one settings file
meant to be committed and shared — `settings.local.json` is gitignored, and `~/.claude/settings.json`
is your machine only.

```json
{
  "hooks": {
    "PostToolUse": [
      {
        "matcher": "Read",
        "hooks": [
          {
            "type": "command",
            "command": "hancrafted markdown assess --hook"
          }
        ]
      }
    ]
  }
}
```

If the file already has a `hooks` key, add the `PostToolUse` entry beside what is there rather than
replacing the object.

**3. Prove it works** before trusting its silence. The hook reads the same payload Claude Code sends,
so you can hand it one yourself — point it at a file you know is stale:

```sh
printf '{"tool_input":{"file_path":"%s"}}' "$PWD/docs/runbooks/some-stale-file.md" \
  | hancrafted markdown assess --hook
```

A JSON object comes back if it would speak, and nothing at all if it would not. **Do this step.** A
mistyped path in `settings.json` leaves the hook silently disabled, and a hook that never fires is
indistinguishable from a corpus that is entirely fresh.

**4. Confirm the session picked it up, which is a separate question from step 3.** A file watcher
normally reads settings edits without a restart, but the official guide names the failure mode
itself: if the entry has not appeared after a few seconds, the watcher may have missed the change and
the session must be restarted to force a reload. Open `/hooks` and look for the entry under
`PostToolUse`. It is a read-only viewer — it cannot add or change anything — but it answers the only
question that matters here, which is whether **this** session will run the hook.

Measured 2026-09-09 in a throwaway repository: `init.mjs` reported `{"step":"hook","done":"wired"}`,
and every `PostToolUse:Read` afterwards resolved to an unrelated plugin hook instead. The entry was
in the file. It was not in the session. **Written is not wired, and wired is not running.**

## What it needs

| Requirement                                      | Why                                                                                |
| ------------------------------------------------ | ---------------------------------------------------------------------------------- |
| `hancrafted.config.yaml` above the file    | The hook walks up from the file to find it, and that directory becomes the root    |
| `hancrafted` on the hook shell's `PATH`          | The command names the binary; Claude Code reports a hook error when it is missing  |
| At least one rule with `staleInstruction`            | Without a sentence there is nothing to say, though the evidence still travels      |

The root is found from the **file**, never from the working directory. That is what makes it work in
a git worktree, where `${CLAUDE_PROJECT_DIR}` stays pinned to wherever the session started, and in a
session opened inside a subdirectory.

## It sees the `Read` tool and nothing else

`matcher: "Read"` is an exact tool-name match. The docs are explicit that a matcher of bare letters
matches that tool only — an `"Edit|Write"` matcher "fires only when Claude uses the `Edit` or `Write`
tool, not when it uses `Bash`, `Read`, or any other tool" — and the same holds in reverse here.

**So an agent that opens files with `Bash cat`, `grep`, `head` or `Glob` will never fire this hook,
however correctly it is wired.** Measured 2026-09-09: a session made zero `Read` calls, routed every
file through `Bash`, and then explained confidently how the hook works. The hook could not have run
once.

That is a property of the agent harness's tool choice, not something this hook can fix. It is also
why the demo asks the user to say "read this file" in a fresh session rather than leaving the tool
choice open.

## It leaves no trace when it stays quiet

The hook writes nothing: no log file, no row per read. A silent run and a run that never happened
look the same from the outside. Two checks tell them apart: step 3 above proves the command answers,
and `/hooks` proves this session will call it. When both hold and the hook is still silent, the
corpus is fresh.

## When it speaks, and when it does not

It speaks on one answer and stays silent on every other. Silence is not a failure mode here — it is
the same thing the hook's absence would look like, which is what tenet 11 asks of every layer above
the floor.

| What happened                                         | The hook   |
| ----------------------------------------------------- | ---------- |
| Any Module answered `REVIEW`                          | **Speaks** |
| It answered anything else                             | Silent     |
| Never asked — the file is not `.md`                   | Silent     |
| Never asked — no config anywhere above the file       | Silent     |
| Could not answer — rejected config, malformed payload | Silent     |

The answers are `hancrafted markdown assess`'s to define, not this hook's, so run it yourself on the file in
question rather than reading a copy of its states here.

One silence is worth naming, because it will look like a bug. A governed file that cannot answer —
no `stale_after`, or frontmatter that will not parse — is a repair the author owes, and the hook says
nothing about it. `hancrafted markdown check` reports it once in your gate; a hook would report it on every read of
every governed file in a corpus that has not adopted `stale_after` yet, and a governance tool that
talks that much gets switched off.

## What the agent is shown

The Operator's sentence travels verbatim on its own line. Everything around it is the evidence the
tool reported, so the agent can check the judgement rather than take it:

```text
markdown-harness: docs/runbooks/deploy.md is past its stale_after.

Re-run these steps against the live system before following them, then move stale_after.

stale_after 2026-01-01T00:00:00Z, assessed at 2026-09-09T15:43:55.206Z. Rule "runbooks": A runbook
that has drifted from the system it describes is worse than none
```

When the winning rule configured no `staleInstruction`, the middle line is absent and the rest is
unchanged. The finding is real either way, and this hook writes no sentence of its own to fill the
gap.

The text arrives beside the tool result as context the agent reads on its next turn. It is not a
chat message, and the user does not see it.

One claim worth keeping honest: the published docs we could reach confirm `additionalContext` for
`UserPromptSubmit`, and were truncated before the `PostToolUse` schema. Its use here rests on
measurement rather than on a cited spec — the transcripts show it arriving, and
`src/packages/cli/tests/assess-hook.test.ts` asserts the envelope. If a future release changes it,
step 3 will still print the envelope while the agent stops hearing anything, which tells that apart
from a fresh corpus.

## It cannot block, and never fails the read

The hook runs on `PostToolUse` — after the read has already happened. There is nothing left to block,
which is the point: the agent asked to read a file and got it, and a layer that turned that into an
error would be worse than no layer. Every refusal inside the hook exits 0 with empty output, and a
malformed payload or a rejected config both land there. A missing `hancrafted` binary is the one
case outside the hook: the shell cannot start it, Claude Code reports a non-blocking hook error, and
the read still succeeds.

## Troubleshooting

**Run step 3 by hand first.** It separates the wiring from the corpus in one look.

| Symptom | Cause |
| --- | --- |
| Step 3 speaks, the session never does | The session has not picked up the settings edit (check `/hooks`, restart if absent), or the agent never used the `Read` tool |
| `/hooks` lists the entry, still silent | The agent is opening files with `Bash cat`, `grep` or `Glob`. A `Read` matcher never sees those. Ask for a `Read` explicitly |
| Step 3 prints nothing on a stale file | The config does not load, or no rule selects the file. `hancrafted markdown check` reports config faults; `hancrafted markdown query <path>` shows what governs the path, and `hancrafted markdown audit` shows a rule reporting `won: 0` |
| Step 3 prints nothing at all | No config above the file, or the file is not `.md` |
| Claude Code reports a hook error | `hancrafted` is not on the hook shell's `PATH`. Run `command -v hancrafted` in that shell |
| Speaks with no sentence, only evidence | The winning rule has no `staleInstruction`. Add one to that rule, not module-wide |
| Fires on files you do not care about | The rule's `folders:` / `fileNames:` reach further than you meant. Narrow it, then re-run `hancrafted markdown audit` |
| Slows every `Read` | Every markdown read spawns one short-lived process. Non-markdown reads cost nothing |
| Worked for one person, nobody else | `hancrafted` is on that person's `PATH` only. Install the binary for everyone who runs the session |

## Reporting back

This is early, and it ships to be argued with rather than adopted quietly. Three things are worth
more than a general impression:

- **A sentence that landed wrong.** Quote the rule's `intent` and its `staleInstruction` text, and say
  what you wanted the agent to do instead. That sentence is the whole product surface here.
- **Silence you did not expect.** Include the output of the by-hand check above — it separates a
  wiring problem from a corpus that really is fresh.
- **Noise.** A rule that fires more often than it earns, and the selector behind it.

Open an issue at <https://github.com/hancrafted/markdown-harness/issues> with the label
`needs-triage`, which is this repository's intake label.

## What this deliberately does not do

- **No steering at write time.** `Edit` and `Write` are not matched. Asking what a rule requires
  _before_ a file is written is `hancrafted markdown query`'s job, and wiring that is a separate decision.
- **No writes, ever.** The hook reads and reports. Moving a `stale_after` is the author's act.
- **No second surface.** This is a hook, not an MCP tool.
- **Not in the binary.** This file arrives with the skill; `hancrafted` only runs the hook.
