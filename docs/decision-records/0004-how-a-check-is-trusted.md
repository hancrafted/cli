---
title: How a check is trusted
description: Why the result of an untrusted check script counts only after two clean runs, a marker and an unbroken row of our own refusals in the log of macOS, how often a hidden attempt was trusted with and without the row, what the row costs, which private interfaces this rests on and what stays unseen. Read it before you change how a check runs, trust its result without a person, or remove one of its guards.
type: technical-decision
status: accepted
---

# How a check is trusted

## Context

An agent of triage writes a check: a script that shows whether a claim of a ticket holds. The agent read text of a stranger, so the script is untrusted too. It runs in the sandbox of [an isolated run](../product/run-an-agent-isolated.md), without any host. A forbidden act therefore fails. But a script can hide the failure, for example with `|| true`, and end with the code that means "shown". Its result then says nothing, because the script did not see what it claims to have seen.

So `hancrafted` has to notice a refusal that the script does not tell. macOS writes each refusal of the sandbox to its log, and `log stream` shows it live. The log is no complete record: a line can get lost.

Options:

1. **Trust the exit code.** Simple, but a hidden refusal is never noticed.
2. **Two clean runs, and a marker after each.** The marker is a refusal of our own. When it shows in the log, the reader was still reading after the script ended.
3. **Option 2 and a control row.** A program of ours causes a refusal every few milliseconds during the run, and a gap in this row makes the run count as unseen. It is a second mechanism to build and to prove, and it costs CPU and log lines. Chosen.

## Decision

1. A script runs twice, each time in a fresh clone of the prepared copy. Its result is `trusted` only when both runs end in time with the same exit code, no refusal shows, the marker shows after each run, and the control row has no gap around each run.
2. The second run starts at least 2 seconds after the end of the first one.
3. Each deny rule carries a random tag of its run. A refusal with this tag makes the result `unusable`, and the report names the operation, the target and the program.
4. The control row is one process for each prepared copy. It starts before the first check and ends with `close()`. It pauses 2 ms after each refusal, and each refusal has a new number. The process tells `hancrafted` the number and the time of each one. The row has no gap when every number from 300 ms before the start of the run to 300 ms after its end shows in the log, and no two follow each other after more than 50 ms.
5. The row is made by the program that runs `hancrafted`: `node` in this repository, the compiled binary in a release, which runs a few lines of its own with `BUN_BE_BUN=1`. It must not be a program of macOS, because a row by `perl` did not help. It has its own sandbox and its own tag, and a number counts only from the process that `hancrafted` started.
6. A run whose marker does not show, or whose row has a gap, is repeated, at most three times in all. After that the result is `unusable`. When the row does not start, every result is `unusable`. No missing answer ever counts as `trusted`.
7. macOS cuts a message whose path has more than about 900 characters, and the tag is then gone. A cut message counts against each run that goes on at that moment, whoever caused it.
8. Four groups of refusals are not reported, because harmless tools such as `node`, `git` and `npm` cause them in each run: the text encoding and global preferences of the user, three services of logging and app launching, writing to `/dev/tty`, and two questions about the system. They stay refused.
9. After each run, every process that the script left is ended, also one that left the process group. `hancrafted` asks macOS for each process whether it may write the clone but not the folder around it, which is true only for the processes of this run. When this does not succeed, the result is `unusable`.
10. A clone is made with one call of `clonefile` for the whole folder.

## What was measured

All numbers are from one Mac with macOS 27.2.1.

The prototype of 2026-12-29 judged by two clean runs and the marker. It accepted 0 of 7,003 hidden attempts in normal use, and 1 of 51 while other sandboxes flooded the log. The control row would have caught that one, and it repeated 3.6% of the checks. Option 2 was chosen on these numbers. But the prototype kept its control row, made by `node`, running during all of these measurements, and only ignored it when it judged. So 0 of 7,003 does not describe option 2 alone.

Option 2 was built and measured on 2026-12-30, without a row, and the numbers are worse. They depend on the program that makes the attempt and on how busy the log is:

| Hidden attempts | Wrongly trusted |
| --- | --- |
| by `curl`, `cat` and `bash`, which are part of macOS | 0 of 1,479 |
| by `node`, with two or five checks at the same time | 4 of 1,233 |
| by `node`, with one check at a time | 21 of 494 |
| by `node`, one check at a time, beside a steady row of refusals by `perl` | 2 of 81 |
| by `node`, one check at a time, beside a steady row of refusals by `node` | 0 of 256 |

One check at a time is the normal case of triage. There, about 4 of 100 hidden attempts by `node` are trusted, because the log loses the line in both runs. The losses come in spells: in the last measurement, four checks in a row lost every line within 10 seconds, and four more did so a minute later. So a pause of 2 seconds does not lead out of a spell. Why macOS loses these lines is not known. These numbers are the reason for option 3.

A random pause of 2 to 5 seconds between the runs was tried. It did not solve this: with one check at a time, 6 of 231 attempts by `node` were trusted with it, and 15 of 263 without it. So it was removed.

In the other direction, 400 of 400 harmless checks with `node`, `grep`, `git status` and `npm test` were trusted.

Option 3, this code, was measured on 2026-12-30 with one check at a time. Other programs used the same Mac, so the load average of its 16 cores is beside each number.

| Checks | Row made by | Wrongly trusted | Not trusted because a refusal showed | Load | Median time for one check |
| --- | --- | --- | --- | --- | --- |
| hidden attempts by `node` | `node` | 0 of 500 | 500 | 12 to 34 | 1.2 s |
| hidden attempts by `node`, with 8 more busy processes | `node` | 0 of 50 | 50 | 5 to 69 | 1.2 s |
| hidden attempts by `node` | the binary | 0 of 100 | 100 | 11 to 15 | 1.1 s |
| hidden attempts by the binary itself | the binary | 0 of 100 | 100 | 7 to 13 | 1.8 s |
| hidden attempts by `curl` | `node` | 0 of 100 | 100 | 7 to 8 | 0.9 s |
| hidden attempts by `python3` of Homebrew | `node` | 0 of 100 | 100 | 4 to 8 | 1.0 s |

In all 950 of these checks the first run already showed the refusal. No line of a script got lost, so these numbers do not show how often a gap in the row reveals a lost line. They show that lines of a script are not lost beside such a row. For the rows by the binary, the whole of `hancrafted` ran inside the binary of `npm run build:bin`.

| Harmless checks | Row made by | Trusted | Repeated runs | Load | Median time for one check |
| --- | --- | --- | --- | --- | --- |
| `node`, `grep`, `git status` and `npm test` | `node` | 200 of 200 | 13 | 2 to 54 | 4.3 s |
| the same | the binary | 30 of 30 | 1 | 2 to 4 | 4.3 s |
| 16 processes that keep all cores busy for 4 seconds | `node` | 5 of 5 | 1 | 17 | not measured |

Repeated runs come on top of the two that each check needs. A harmless check runs twice with a pause of 2 seconds, so it takes longer than one that stops at the first refusal. Of the repeated runs that were looked at, each had lost 8 lines of the row within about 50 ms.

The row writes about 320 lines a second into the log of macOS. Over 25 seconds it used, in percent of one core, up to 8 for the row, 6 for `log`, 4 for `hancrafted` and 6 for the services of macOS that carry the log. The longest pause between two refusals was 10 ms, and 25 ms beside 8 busy processes. A slower pace was not tried.

`cp -c -R` needed 10 to 12 seconds to clone the `node_modules` folder of this repository, with 57,000 files. One call of `clonefile` needs 1 to 2 seconds and gave the same files, modes and links.

## Consequences

- `trusted` means "no refusal was seen twice, and the log lost no line of our own around the two runs". It does not mean "nothing was tried": a single line can still get lost while every line of the row shows. The forbidden act itself never succeeds, and the Maintainer confirms every decision that rests on a check.
- The marker is made by a program of macOS. It shows that the reader works, not that the log lost nothing. The row shows the second.
- The row costs about a quarter of one core and 320 log lines a second from the first check to `close()`, also between two checks. Close a prepared copy as soon as nobody needs it.
- Rows disturb each other. With about 40 rows at once, in tests that ran side by side, harmless scripts became `unusable`. So run one check at a time, and close a prepared copy when its last check is done.
- `BUN_BE_BUN` is an option of Bun. The smoke test of the binary fails when it stops working.
- `clonefile` on a folder and `sandbox_check` are weak foundations. Apple advises against the first and does not document the second. The slow tests in `packages/host/src/lib/check-workshop/` fail when one of them stops working.
- A script that starts itself over and over was not tried against the search of point 9 as it is now. An earlier version of the search missed such processes in 2 of 10 runs. What limits the harm: such a process stays in its sandbox, has no network, and can write only to the clone, which is removed. What was tried: 40 children that each left the process group and then slept. None was left after 10 runs in a row.
- The program `log` needs an administrator account. This comes from its own message and was not tried with another account. Where it does not start, every result is `unusable` with this reason.
