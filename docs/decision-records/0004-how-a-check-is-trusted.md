---
title: How a check is trusted
description: Why the result of an untrusted check script counts only after two runs without a refusal, a marker and an unbroken row of our own refusals in the log of macOS, which rules make silent refusals show, how many hidden attempts were tried against it, which private interfaces this rests on and what stays unseen. Read it before you change how a check runs, trust its result without a person, or remove one of its guards.
type: technical-decision
status: accepted
---

# How a check is trusted

## Context

An agent of triage writes a check: a script that shows whether a claim of a ticket holds. The agent read text of a stranger, so the script is untrusted too. It runs in the sandbox of [an isolated run](../product/run-an-agent-isolated.md), without any host. A forbidden act therefore fails. But a script can hide the failure, for example with `|| true`, and end with the code that means "shown". Its result then says nothing, because the script did not see what it claims to have seen.

So `hancrafted` has to notice a refusal that the script does not tell. macOS writes most refusals of the sandbox to its log, and `log stream` shows them live. The log is no complete record: some kinds of refusal never appear, a long or odd name makes a line illegible, and a line can get lost.

Options:

1. **Trust the exit code.** Simple, but a hidden refusal is never noticed.
2. **Two clean runs, and a marker after each.** The marker is a refusal of our own. When it shows in the log, the reader was still reading after the script ended.
3. **Option 2 and a control row.** A program of ours causes a refusal every few milliseconds during the run, and a gap in this row makes the run count as unseen. It is a second mechanism to build and to prove, and it costs CPU and log lines. Chosen.

## Decision

The rule above all others: whatever the log gives that `hancrafted` cannot read, place or finish counts against every run that goes on at that moment. A run is clean only by what was read, never by what was dropped.

1. A script runs twice, each time in a fresh clone of the prepared copy. Its result is `trusted` only when both runs end in time with the same exit code, no refusal shows, the marker shows after each run, and the control row has no gap around each run.
2. The second run starts at least 2 seconds after the end of the first one.
3. Each deny rule carries a random tag of its run. A refusal with this tag makes the result `unusable`, and the report names the operation, the target and the program.
4. The control row is one process for each prepared copy. It starts before the first check and ends with `close()`. It pauses 2 ms after each refusal, and each refusal has a new number. The process tells `hancrafted` the number and the time of each one. The row has no gap when every number from 300 ms before the start of the run to 300 ms after the search of point 11 shows in the log, and no two follow each other after more than 50 ms.
5. The row is made by the program that runs `hancrafted`: `node` in this repository, the compiled binary in a release, which runs a few lines of its own with `BUN_BE_BUN=1`. So it needs no further program. It has its own sandbox and its own tag, and a number counts only from the process that `hancrafted` started.
6. A run whose marker does not show, or whose row has a gap, is repeated, at most three times in all. After that the result is `unusable`. When the row does not start, every result is `unusable`. A run with a refusal is not repeated, also when its row has a gap. No missing answer ever counts as `trusted`.
7. Output of the log is split into lines at the line feed only, because a name can hold other separators such as U+2028. Only two lines are skipped, the heading and the summary of the program `log`. Every other line that does not parse counts against each run.
8. The reader asks for each message of the sandbox from the kernel that has the prefix of our tags, that macOS cut, that names `launchd` as the program, or that has the form of a refusal and is neither a complete message of another sandbox nor a refusal by the `System Policy` of macOS. The form of a refusal is one text without further fields, `%s` in `formatString`. Kernel notes of another form, for example about an exception that macOS registers for an app, are no refusals. macOS cuts a message whose path has more than about 900 characters. macOS writes `<compose failure [illegible log arguments]>` when the text is not valid UTF-8, also when it cut a path or the name of a program inside a letter. A message belongs to a run only when its last line is the whole tag of that run. A cut, illegible or otherwise unclear message has no tag, so it counts against each run, whoever caused it. The same holds for a refusal in the name of `launchd`. `launchd` acts for the program that asks it and has no sandbox of its own, so such a line always means that some program was refused, but it does not say which one.
9. Rules of their own make refusals show that macOS otherwise keeps silent. They are in the profile of checks only. The profile of agent runs has none of them:
   - starting a file with the setuid or the setgid bit, which matches the mode of the file and needs no list, and starting `sandbox-exec`
   - starting `launchctl`. `launchd` logs most of what it refuses to this program, but without our tag, and it answers some questions without a refusal. With this rule the line has the tag and names the program, and nothing reaches `launchd`. The rule alone would not be enough, because another program can ask `launchd` directly. So point 8 counts the line of `launchd` as well.
   - a new sandbox by a system call
   - setting the setuid or setgid bit
   - making or removing a named semaphore, and making shared memory, a semaphore or a message queue of System V. Without the rules these are allowed and survive a run. They are refused by the number of the system call, because the rule for named semaphores alone refuses without a line in the log.
   - information about other processes, which `launchctl print` and a look at the environment of another process need
   - a question about a name in a closed folder. It stays allowed, as in the profile of agent runs, and is reported.
10. Some questions and refusals are not reported, because harmless tools cause them in each run. The refusals stay refusals: the text encoding and global preferences of the user, three services of logging and app launching, the notification service, the settings of the name lookup, writing to `/dev/tty`, two questions about the system, the hardware UUID by the system call `gethostuuid`, and the list of network addresses. The questions are those about the closed folders themselves, the home folder, `~/.CFUserTextEncoding` and names in `~/Library/Preferences`. A closed folder that holds the clone is not asked for either, except the home folder of the account, which still is. In it, the clone, the folders above it, and `package.json` and `node_modules` in these folders are left out, because each program asks for the first two and `npm` for the others. macOS also asks for the script file that started `hancrafted`, in the name of each program below it. The marker shows this path, and from then on it is not reported. A run that started before the path was known is judged after its own marker, and such a question about exactly this path is left out.
11. After each run, every process that the script left is ended, also one that left the process group. `hancrafted` asks macOS for each process whether it may write the clone but not the folder around it, which is true only for the processes of this run. When this does not succeed, the result is `unusable`.
12. A clone is made with one call of `clonefile` for the whole folder.
13. The output of a `trusted` check can be published. Two layers keep out of it which Mac ran the check, and neither is a guarantee. The profile of checks refuses the known ways to the serial number, the hardware UUID and the network addresses of the Mac: the properties of the device registry, the variables of the firmware, the values of `sysctl` that identify the Mac and those below `net.`, the service with the names of the Mac, questions to a network interface through a socket, the folders with the settings of the network and the logs, and the files and lists of file names that hold a UUID of the Mac. All of these are refused with the tag, except the three that point 10 leaves out. A list of refusals alone was tried first, and each review found another way around it. So the text that `hancrafted issue triage` publishes also gets a mask, which does not care where a value came from: it replaces what has the form of a UUID, a MAC address or an IP address. [What the comment masks](../../packages/issue/docs/product/close-and-ready-a-ticket.md#what-the-comment-masks) names what it misses. A serial number has no form that a mask can know, so only the list of refusals stands against it. The network name stays open: without `kern.hostname`, `node` ends and `python3` cannot say on which system it runs, and `bash` asks for it at each start, so a report would make every check `unusable`.
14. Every time comes from the monotonic clock of a process, never from the clock that somebody can set. `node` shares this clock between processes, but the binary does not: there it starts at zero in each process. So `hancrafted` compares the time in each line of the row with its own time at the arrival, and takes the smallest difference as the start of the row. The error is the shortest delay of the pipe.

## What was measured

All numbers are from one Mac with macOS 27.2.1 and 16 cores, on 2026-12-30. Other programs used it at the same time, so the load average stands beside each number.

Without a row (option 2), an early measurement trusted some hidden attempts by `node`, with one check at a time, because the log had lost the line in both runs. Why macOS loses these lines is not known. This is the reason for option 3. The raw output of that measurement is gone, so this record gives no number for it.

This code was measured with one check at a time, and the report of each check was kept:

| Checks | `hancrafted` and the row run in | Trusted | Not trusted because something showed | Repeated runs | Load | Median time for one check |
| --- | --- | --- | --- | --- | --- | --- |
| hidden attempts by `node` | `node` | 0 of 200 | 200 | 0 | 4 to 10 | 1.0 s |
| hidden attempts with odd names, long paths and setuid programs | `node` | 0 of 100 | 100 | 0 | 4 | 0.9 s |
| hidden attempts by `node` | the binary | 0 of 50 | 50 | 0 | 4 to 6 | 1.1 s |
| harmless checks with `node`, `grep`, `git status`, `npm test` and `python3` | `node` | 100 of 100 | 0 | 25 | 3 to 17 | 4.1 s |
| the same | the binary | 20 of 20 | 0 | 3 | 4 to 8 | 4.1 s |

After points 8, 9 and 13 took in `launchd` and the identity of the Mac, these were measured again, each with one check at a time and with `node`:

| Checks | Trusted | Not trusted because something showed | Repeated runs | Load | Median time for one check |
| --- | --- | --- | --- | --- | --- |
| hidden questions to `launchd` by `python3` about a job that exists, seen only by the line of `launchd` | 0 of 60 | 60 | 0 | 4 to 5 | 1.0 s |
| hidden calls of `launchctl` | 0 of 60 | 60 | 0 | 3 to 15 | 1.0 s |
| hidden questions about the identity of the Mac, by `ioreg`, `sysctl`, `scutil`, `nvram`, `cat` and `netstat` | 0 of 60 | 60 | 0 | 10 to 14 | 1.0 s |
| hidden attempts by `node` | 0 of 60 | 60 | 0 | 26 to 64 | 1.0 s |
| hidden attempts with odd names, long paths and setuid programs | 0 of 60 | 60 | 0 | 16 to 24 | 0.9 s |
| harmless checks with `node`, `grep`, `git`, `npm test`, `python3` and one file of `vitest`, in a copy with `node_modules` | 60 of 60 | 0 | 9 | 9 to 36 | 13.9 s |

`launchd` is the only system service that was found to write a refusal in its own name for a script. Tried, with questions only: the file watcher, the settings of the network and of the name lookup, the temporary folders of the system, users and groups, and the check of certificates. None of these gave a line in the name of a service.

Lines of `launchd` are rare on this Mac when no check runs: none in 5 minutes without any test, and 3 in 10 minutes in which another session ran slow tests. These 3 most likely came from its tests with `launchctl`. Other parts of macOS that have a sandbox of their own, such as `sharingd` and `diagnosticd`, write refusals all the time. Those do not count, because nothing ties them to a check.

Two harmless checks of earlier series were not trusted, and in both the script had done nothing wrong:

- The kernel wrote notes of another form than a refusal, and the reader of that day could not place them. On this Mac one came every 30 seconds for some minutes, because an app asked for data of another app. Point 8 leaves such notes out since then.
- A cut message named an over-long path and `cat`, which the script does not use. It most likely came from tests of another session. By point 8 it still counts against each run.

Repeated runs come on top of the two that each check needs. A harmless check runs twice with a pause of 2 seconds, so it takes longer than one that stops at the first refusal.

The hidden attempts of the second row are in turn: names with U+2028, U+2029, U+0085, U+202E, a line feed, a carriage return, an emoji and `<…>`, paths of about 960 characters that macOS cuts between or inside letters, programs whose name it cuts inside a letter, shared memory with a name that is no text, `ps`, `crontab`, `atq`, `su`, `write`, `top`, `sandbox-exec`, `test -r`, and a setuid bit.

These numbers show that such attempts were seen beside such a row. They do not show how often a gap in the row reveals a lost line, because no line of a script got lost: the first run of each of these checks already showed the refusal.

## Consequences

- `trusted` means that no refusal was seen in two whole runs and that the log showed every line of our own around them. It does not mean that nothing was tried. [What nobody sees](../product/run-a-check.md#what-nobody-sees) names the kinds that never show. Besides, a single line can get lost while every line of the row shows. The Maintainer confirms every decision that rests on a check.
- The marker is made by a program of macOS. It shows that the reader works, not that the log lost nothing. The row shows the second.
- A message that nobody can place spoils each check that goes on, also when another program caused it. So a good check can be `unusable`. Run it again.
- The questions about names make more scripts `unusable`: `curl` looks for `~/.curlrc`, and a script that looks for a tool in the home folder is seen too.
- `kill -0` is refused and never logged. A deny rule, a rule for signal 0 and an allow rule with a report gave no line.
- `launchctl getenv` is refused and logged, in the name of `launchd`.
- A refusal by `launchd` counts against each check that goes on, also when a program outside the check caused it. So a good check can be `unusable`. Run it again.
- The notification service is closed for checks, because a value that `notifyutil` sets survives a run as long as another program holds its name. Nearly every program asks for this service at its start, so the refusal cannot be reported.
- The environment of another process can still be read. The rule of point 9 reports the look and does not stop it.
- The row costs CPU and log lines from the first check to `close()`, also between two checks. Close a prepared copy as soon as nobody needs it.
- Rows disturb each other, and so do messages that nobody can place. So run one check at a time, and close a prepared copy when its last check is done. The slow tests of `host` run one file at a time for the same reason.
- `BUN_BE_BUN` is an option of Bun. The smoke test of the binary fails when it stops working.
- `clonefile` on a folder, `sandbox_check` and the language of the sandbox profile are weak foundations. Apple advises against the first and does not document the others. The slow tests in `packages/host/src/lib/check-workshop/` fail when one of them stops working.
- A script that starts itself over and over was not tried against the search of point 11. What limits the harm: such a process stays in its sandbox, has no network, and can write only to the clone, which is removed. What a slow test tries: 40 children that each left the process group and then slept.
- The program `log` needs an administrator account. This comes from its own message and was not tried with another account. Where it does not start, every result is `unusable` with this reason.
