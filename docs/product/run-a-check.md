---
title: Run a check
description: How hancrafted runs an untrusted check script twice in a sandbox without a network, what `trusted` means, what makes its result unusable, how to give it a time limit, what the script gets, which acts nobody sees, and what an output can still tell about this Mac. Read it before you write a check, prepare a copy for one or rely on its result.
type: product
---

# Run a check

A check is a script that an agent wrote and that nobody has read. `hostCheckWorkshop` runs it without giving it a network, a credential or the content of another checkout, and says whether its result can be trusted.

`trusted` means: in two whole runs, `hancrafted` saw no refusal and no question about a name in a closed folder, and the log of macOS showed every refusal of our own around both runs. It does not mean that the script tried nothing. [What nobody sees](#what-nobody-sees) names the acts that never show.

It works on macOS only. On another platform it refuses before anything starts. [`hancrafted issue triage`](../../packages/issue/docs/product/close-and-ready-a-ticket.md) uses it for the evidence of a ticket.

[How a check is trusted](../decision-records/0004-how-a-check-is-trusted.md) gives the reasons and the measured numbers.

## Prepare a copy

`prepare({ repository, commit }, commands)` makes a copy of the commit, as for [an isolated agent](run-an-agent-isolated.md), and runs the commands in it, for example `npm ci --ignore-scripts --no-audit --no-fund`.

- The commands run outside the sandbox and with a network. So give only commands that you trust, and none that run code of the commit.
- They get your real home folder, because `npm` keeps its cache there. So they can read `~/.npmrc` and everything in it, also a token. They are your own commands, and nothing hides this file from them.
- No variable of the environment that holds a token reaches them. They get only the variables that an isolated agent gets too.
- All commands together have 10 minutes. A command that is still running then gets TERM, and KILL one second later. The step ends one second after that, also when a process that left the group still holds the output. After a command that fails, `problem` names it with the end of its output, and every check is `unusable` with this reason.
- `place` is a place for `agentHarness.run`. An agent that runs there works in its own clone of the prepared copy.
- `close()` removes the copy. It waits for a check that is still running. A later `check()` is refused with `this prepared copy is closed`.

## Run a script

`check(script)` runs the script with `/bin/bash` in a fresh clone of the prepared copy, and a second time in another clone at least 2 seconds later. A run does not see the files that another run changed, because each run has its own clone. It also cannot leave a named semaphore, shared memory or a message queue for the next run: making one is refused and makes the check `unusable`. Setting a value of the notification service is refused too, but does not show. Checks of one prepared copy run one after the other. Do not run checks of two copies at the same time, because their rows of refusals disturb each other.

The result is `trusted` when both runs ended with the same exit code and nothing speaks against them. It is `unusable` when one of these is true, and `reasons` says which:

- A run took more than 2 minutes. It is then ended with all its processes.
- The time that the caller gave is over. The only reason of `hancrafted` is then `no time left`.
- A run was ended by a signal.
- A run tried something forbidden, also when the script hid the failure. The reason names the act, the target and the program. When `launchd` refused something, the reason names `launchd`, because the log does not say which program asked. It can then come from a program outside the check.
- A run asked for a name in a closed folder, for example with `test -e`, `test -r`, `stat` or `cd` on another checkout. macOS allows the question, so the script gets an answer that depends on this Mac.
- The log of macOS held a line that `hancrafted` cannot read or cannot place during a run. This can come from another program. When nothing else speaks against the run, it carries `isUnclear`, because nobody can tell whether the script or another program was refused.
- The two runs ended with different codes.
- The log of macOS did not show what `hancrafted` has to see there: a refusal of our own after each run, and a steady row of them around it. `hancrafted` first repeats such a run, at most three times in all.

`check(script, { milliseconds })` ends in this time, repeated runs and the wait for an earlier check of the same copy included. When it is over, the script gets KILL, and `check` answers at once with the runs that were complete by then. No run starts after that. `close()` still waits until the last processes are gone. A time above 2,147,483,647 ms, which is almost 25 days, counts as this time. `NaN` is refused with `the time for a check is no number`.

No limit depends on the clock of the system. Someone can set it during a check, and nothing changes.

`runs` can hold fewer than two runs, because `hancrafted` stops at the first one that spoils the result. The output of a run holds errors too, at most the last 20,000 characters. A space stands for each control character, and characters without a width, such as a zero-width space, are left out. Treat it as text from a stranger.

## Stop a check

After INT (Ctrl-C), TERM and HUP, `prepare` and `check` never answer, so the caller cannot act on half a result. `hancrafted` ends the prepare command or the script, the reader of the log and the row of refusals. It then searches for processes that left the group of the script, as after a normal run, removes every copy and ends with 130, 143 or 129. [Stop a run](run-an-agent-isolated.md#stop-a-run) says how long it waits, and which commands handle a signal themselves.

- A process that left the group of a prepare command is not searched for, neither here nor after a normal end, because a prepare command runs outside the sandbox.
- KILL cannot be handled. It leaves the script running without a time limit, the reader of the log for up to an hour, and the copies in the temporary folder as `iso-*`. The row ends by itself, because nobody reads it any more.

## What a script can use

- The files of its clone, and the programs of the system and of `/opt/homebrew`. A program below the home folder cannot start.
- No program that runs as another user or group, such as `ps`, `top`, `crontab` or `su`, no `sandbox-exec` and no `launchctl`. A check that uses one is `unusable`.
- A home folder and a temporary folder inside the clone. `mktemp` without a template ignores `TMPDIR` on macOS and is refused. Write `mktemp "$TMPDIR/name.XXXX"`.
- `python3` without its cache of compiled modules, because `PYTHONDONTWRITEBYTECODE=1` is set. The locks and pools of its module `multiprocessing` need a named semaphore and make a check `unusable`.
- Not the known ways to the serial number, the hardware UUID and the network addresses of this Mac, because the output of a check can be published. They are refused, but this is no guarantee. [What tells which Mac this is](#what-tells-which-mac-this-is) lists them and says what still gets out.
- No network, no name lookup and no server, not even on `localhost`. A test that starts a server makes the check `unusable`.

## What nobody sees

These acts never show in the log, so a check that does them can be `trusted`:

- `kill -0` on a process outside, and other questions about a process that macOS allows, such as `getsid`. The script learns whether the process exists.
- A question to `launchd` about a job that does not exist, from a program other than `launchctl`. The answer is that there is no such job. A question about a job that exists is refused and shows.
- Changes of files in closed folders. A program that watches `/private` for changes gets the names of files that others change below `/private/tmp`, but not their content.
- Questions that macOS allows about the system: the list of processes by `sysctl`, the time, the load and the host name.
- A question about a name in the closed folder that holds the temporary folder. This is the whole closed folder, normally `/private/var/folders`, and not only the temporary folder. When the temporary folder is below the home folder, it is `/Users` without your home folder, so a question about any other name in your home folder still shows.
- A question about the names of the closed folders themselves, about the folders above the clone, about `package.json` and `node_modules` in them, and about names in `~/Library/Preferences`. Harmless tools ask there in each run. The content stays closed.
- A question about the script file that started `hancrafted`. macOS asks for it in the name of each program that we start.
- A refusal that does not come from the sandbox, such as a file that belongs to another user, or a copy of a system program that macOS ends at its start.
- Refusals that harmless tools cause in each run. The decision record lists them.
- A refusal whose line the log loses while it shows every refusal of our own around it. [How a check is trusted](../decision-records/0004-how-a-check-is-trusted.md#what-was-measured) says how many hidden attempts were tried. That is a measurement and no guarantee. The forbidden act itself has failed even then.

A script can read the environment of other processes of the same user, `hancrafted` itself included, as [an isolated agent can](run-an-agent-isolated.md). No rule closes this. The log shows it, so the check is `unusable`, but the output of the run can hold what the script read. The script has no network to send it. Do not export a token in a shell while a check runs, and pass the output of an `unusable` check to nobody. A reason that names a refusal can hold such text too, because the script chooses the names of files and programs, so do not publish it either. `hancrafted issue triage` [does neither](../../packages/issue/docs/product/close-and-ready-a-ticket.md#what-the-comment-shows).

The program `launchctl` cannot start inside a check, so it cannot start, load or remove a job, and cannot read or change a variable of the session. Another program can still ask `launchd` directly. `launchd` refuses this too, and its refusal counts.

## What tells which Mac this is

The output of a check can end in a public ticket. So the sandbox refuses the ways that are known to tell which Mac ran it. This is a list and no guarantee: macOS has more ways than anybody has listed, and reviews found new ones several times. So whoever publishes an output has to look for such values too. The comment of `hancrafted issue triage` [masks what looks like one](../../packages/issue/docs/product/close-and-ready-a-ticket.md#what-the-comment-masks).

These are refused, and all but the last two make the check `unusable`:

- the device registry with the serial number and the hardware UUID, which `ioreg` and `system_profiler` read
- the values of `sysctl` that identify the Mac or its installation, such as `kern.uuid`, and everything below `net.`, such as routes and open connections
- the settings of the system about its name and network, which `scutil` reads, and their files
- the variables of the firmware, which `nvram` reads
- the content of `/private/var/log`, `/private/var/db/diagnostics` and `/Library/Logs`
- the names of the files in `/Library/Preferences`, `/Library/Application Support/CrashReporter` and `/Library/Catacomb`, because some of them hold a UUID of the Mac. A file in `/Library/Preferences` whose name the script knows can still be read, except the settings of the network and `com.apple.powerd.charging.plist`.
- the content of `/private/var/db/com.apple.modelcatalog` and `/private/var/run/bootSessionMA.txt`
- a question to a network interface through a socket (`ioctl`), which gives its MAC address and its network addresses
- the hardware UUID by the system call `gethostuuid` and the list of network addresses, for example by `ifconfig` or `os.networkInterfaces()` of `node`. `sw_vers`, `plutil` and `npm` ask for them in each run. They get no answer, and nothing shows.
- the settings of the name lookup, which `vitest` asks for in each run. They get no answer either, and nothing shows.

These still get out, and a check that prints them can be `trusted`. Look for them before you publish an output:

- The network name of the Mac, by `hostname`, `uname -n`, `$HOSTNAME` or `os.hostname()`. `bash` reads it at each start, and `node` ends when it gets no answer.
- The name of your account and your full name, by `id`, `whoami` or `os.userInfo()`.
- The UUID of the disk volume, by the system call `getattrlist`, which most programs use for other questions.
- The UUID of the present start of macOS, which stands in names of files in `/private/var/db/systemstats`.
- Everything that is asked for in a way that is not in the list above.
- The model, the processor, the memory and the version of macOS.
- A name in a file that every program can read outside the closed folders. The history of Homebrew in `/opt/homebrew/.git` holds the network name on the Mac where this was tried.
