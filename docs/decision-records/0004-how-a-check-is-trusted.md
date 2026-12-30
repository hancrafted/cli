---
title: How a check is trusted
description: Why the result of an untrusted check script counts only after two clean runs and a marker in the log of macOS, how often a hidden attempt still slips through and what would prevent it, which private interfaces this rests on and what stays unseen. Read it before you change how a check runs, trust its result without a person, or remove one of its guards.
type: technical-decision
status: accepted
---

# How a check is trusted

## Context

An agent of triage writes a check: a script that shows whether a claim of a ticket holds. The agent read text of a stranger, so the script is untrusted too. It runs in the sandbox of [an isolated run](../product/run-an-agent-isolated.md), without any host. A forbidden act therefore fails. But a script can hide the failure, for example with `|| true`, and end with the code that means "shown". Its result then says nothing, because the script did not see what it claims to have seen.

So `hancrafted` has to notice a refusal that the script does not tell. macOS writes each refusal of the sandbox to its log, and `log stream` shows it live. The log is no complete record: a line can get lost.

Options:

1. **Trust the exit code.** Simple, but a hidden refusal is never noticed.
2. **Two clean runs, and a marker after each.** The marker is a refusal of our own. When it shows in the log, the reader was still reading after the script ended. Chosen.
3. **Option 2 and a control row.** A program of ours causes a refusal every few milliseconds during the run, and a gap in this row makes the run count as unseen. It is a second mechanism to build and to prove.

## Decision

1. A script runs twice, each time in a fresh clone of the prepared copy. Its result is `trusted` only when both runs end in time with the same exit code, no refusal shows, and the marker shows after each run.
2. The second run starts at least 2 seconds after the end of the first one.
3. Each deny rule carries a random tag of its run. A refusal with this tag makes the result `unusable`, and the report names the operation, the target and the program.
4. A run whose marker does not show is repeated, at most three times in all. After that the result is `unusable`. No missing answer ever counts as `trusted`.
5. macOS cuts a message whose path has more than about 900 characters, and the tag is then gone. A cut message counts against each run that goes on at that moment, whoever caused it.
6. Four groups of refusals are not reported, because harmless tools such as `node`, `git` and `npm` cause them in each run: the text encoding and global preferences of the user, three services of logging and app launching, writing to `/dev/tty`, and two questions about the system. They stay refused.
7. After each run, every process that the script left is ended, also one that left the process group. `hancrafted` asks macOS for each process whether it may write the clone but not the folder around it, which is true only for the processes of this run. When this does not succeed, the result is `unusable`.
8. A clone is made with one call of `clonefile` for the whole folder.

## What was measured

All numbers are from one Mac with macOS 27.2.1.

The prototype of 2026-12-29 judged by two clean runs and the marker. It accepted 0 of 7,003 hidden attempts in normal use, and 1 of 51 while other sandboxes flooded the log. The control row would have caught that one, and it repeated 3.6% of the checks. Option 2 was chosen on these numbers. But the prototype kept its control row, made by `node`, running during all of these measurements, and only ignored it when it judged. So 0 of 7,003 does not describe option 2 alone.

This code was measured on 2026-12-30, without a row, and the numbers are worse. They depend on the program that makes the attempt and on how busy the log is:

| Hidden attempts | Wrongly trusted |
| --- | --- |
| by `curl`, `cat` and `bash`, which are part of macOS | 0 of 1,479 |
| by `node`, with two or five checks at the same time | 4 of 1,233 |
| by `node`, with one check at a time | 21 of 494 |
| by `node`, one check at a time, beside a steady row of refusals by `perl` | 2 of 81 |
| by `node`, one check at a time, beside a steady row of refusals by `node` | 0 of 256 |

One check at a time is the normal case of triage. There, about 4 of 100 hidden attempts by `node` are trusted, because the log loses the line in both runs. The losses come in spells: in the last measurement, four checks in a row lost every line within 10 seconds, and four more did so a minute later. So a pause of 2 seconds does not lead out of a spell. With the row by `node`, no line was lost at all, so the row seems to prevent the loss and not only to notice it. Why macOS loses these lines is not known.

A random pause of 2 to 5 seconds between the runs was tried. It did not solve this: with one check at a time, 6 of 231 attempts by `node` were trusted with it, and 15 of 263 without it. So it was removed.

In the other direction, 400 of 400 harmless checks with `node`, `grep`, `git status` and `npm test` were trusted.

`cp -c -R` needed 10 to 12 seconds to clone the `node_modules` folder of this repository, with 57,000 files. One call of `clonefile` needs 1 to 2 seconds and gave the same files, modes and links.

## Consequences

- A hidden attempt can still be accepted, when the log loses its line in both runs. `trusted` therefore means "no refusal was seen twice", not "nothing was tried". The forbidden act itself never succeeds, and the Maintainer confirms every decision that rests on a check.
- The marker is made by a program of macOS. It shows that the reader works, not that the log lost nothing.
- **Open for the Maintainer:** whether to add a steady row of refusals by a program that is not part of macOS. The numbers above speak for it. Until then, no result of a check may be used without a person.
- `clonefile` on a folder and `sandbox_check` are weak foundations. Apple advises against the first and does not document the second. The slow tests in `packages/host/src/lib/check-workshop/` fail when one of them stops working.
- A process that starts a copy of itself and ends, over and over, can escape the search of point 7. With 40 such processes at once, 2 of 10 searches ended while some were left. The search was made stricter afterwards, and that version was not tried against such a script. A process that escapes stays inside its sandbox and can write only to the clone, which is removed.
- The program `log` needs an administrator account. This comes from its own message and was not tried with another account. Where it does not start, every result is `unusable` with this reason.
