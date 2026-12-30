---
title: Run a check
description: How hancrafted runs an untrusted check script twice in a sandbox without a network, what makes its result unusable, what the script gets and does not get, and which acts nobody sees. Read it before you write a check, prepare a copy for one or rely on its result.
type: product
---

# Run a check

A check is a script that an agent wrote and that nobody has read. `hostCheckWorkshop` runs it without giving it a network, a credential or another checkout, and says whether its result can be trusted. It works on macOS only. On another platform it refuses before anything starts. [`hancrafted issue triage`](../../packages/issue/docs/product/close-and-ready-a-ticket.md) uses it for the evidence of a ticket.

[How a check is trusted](../decision-records/0004-how-a-check-is-trusted.md) gives the reasons and the measured numbers.

## Prepare a copy

`prepare({ repository, commit }, commands)` makes a copy of the commit, as for [an isolated agent](run-an-agent-isolated.md), and runs the commands in it, for example `npm ci --ignore-scripts --no-audit --no-fund`.

- The commands run outside the sandbox and with a network. So give only commands that you trust, and none that run code of the commit.
- They get your real home folder, because `npm` keeps its cache there. So they can read `~/.npmrc` and everything in it, also a token. They are your own commands, and nothing hides this file from them.
- No variable of the environment that holds a token reaches them. They get only the variables that an isolated agent gets too.
- All commands together have 10 minutes. After a command that fails, `problem` names it with the end of its output, and every check is `unusable` with this reason.
- `place` is a place for `agentHarness.run`. An agent that runs there works in its own clone of the prepared copy.
- `close()` removes the copy. It waits for a check that is still running.

## Run a script

`check(script)` runs the script with `/bin/bash` in a fresh clone of the prepared copy, and a second time in another clone at least 2 seconds later. One run never sees what another one changed. Checks of one prepared copy run one after the other. Do not run checks of two copies at the same time, because their rows of refusals disturb each other.

The result is `trusted` when both runs ended with the same exit code and nothing speaks against them. It is `unusable` when one of these is true, and `reasons` says which:

- A run took more than 2 minutes. It is then ended with all its processes.
- A run was ended by a signal.
- A run tried something forbidden, also when the script hid the failure. macOS cuts a long line of its log, and then nobody can tell which program was refused. Such a run counts as well, and carries `isUnclear`.
- The two runs ended with different codes.
- The log of macOS did not show what `hancrafted` has to see there: a refusal of our own after each run, and a steady row of them around it. `hancrafted` first repeats such a run, at most three times in all.

`runs` can hold fewer than two runs, because `hancrafted` stops at the first one that spoils the result. The output of a run holds errors too, at most the last 20,000 characters, without control characters. Treat it as text from a stranger.

## Stop a check

On INT (Ctrl-C), TERM and HUP, `hancrafted` ends the prepare command or the script, the reader of the log and the row of refusals. It then searches for processes that left the group of the script, as after a normal run, removes every copy and ends with 130, 143 or 129. [Stop a run](run-an-agent-isolated.md#stop-a-run) says how long it waits, and which commands handle a signal themselves.

- A process that left the group of a prepare command is not searched for, neither here nor after a normal end, because a prepare command runs outside the sandbox.
- KILL cannot be handled. It leaves the script running without a time limit, the reader of the log for up to an hour, and the copies in the temporary folder as `iso-*`. The row ends by itself, because nobody reads it any more.

## What a script can use

- The files of its clone, and the programs of the system and of `/opt/homebrew`. A program below the home folder cannot start.
- A home folder and a temporary folder inside the clone. `mktemp` without a template ignores `TMPDIR` on macOS and is refused. Write `mktemp "$TMPDIR/name.XXXX"`.
- No network, no name lookup and no server, not even on `localhost`. A test that starts a server makes the check `unusable`.

## What nobody sees

- `test -e`, `stat` and `cd` work on another checkout. They show whether a name that the script knows or guesses exists, with its size and times, but no content. macOS reports nothing, so the result stays `trusted`.
- A refusal can get lost in the log. `hancrafted` notices most moments of loss, because a steady row of its own refusals then has a gap, and repeats the run. In 950 hidden attempts by four programs none was trusted. That is a measurement and no guarantee. The forbidden act itself has failed even then.
- Refusals that harmless tools cause in each run are not reported. The decision record lists them.

`launchctl` cannot start, load or remove a job from inside, and it cannot change the variables of the session. A slow test tries this with jobs of its own.
