---
title: Use the slot pool
description: How to turn the pool on, which slot profile to choose for a machine, every setting and environment variable, and the command that shows who holds slots.
type: product
---

# Use the slot pool

## Contents

- [Recommended settings](#recommended-settings)
- [Turn it on and choose a profile](#turn-it-on-and-choose-a-profile)
- [Change a profile or add one](#change-a-profile-or-add-one)
- [See who holds slots](#see-who-holds-slots)
- [Watch the pool live](#watch-the-pool-live)
- [Settings](#settings)

## Recommended settings

A **slot profile** is a named set of numbers that tells the pool how much of the machine to use. Choose the profile by who uses the machine:

| Who uses the machine | Setting | Why |
| --- | --- | --- |
| You work on it while agents run gates | `slots: "on"`, profile `shared` | Leaves a quarter of the cores outside the pool. With 3 gates per repository, about 7 of 16 cores stayed idle. |
| Only agents use it | `slots: "on"`, profile `agents` | Uses all cores but one. With 3 gates per repository, it was as fast as no pool. |
| One gate at a time | `slots: "off"` | Nothing competes for the CPU, and a single gate is about 5% faster. |
| CI | nothing to set | The pool turns itself off when `CI` is set. |

`shared` is the default. `slots` is a setting of each repository. The profile is your own setting and applies to all your repositories, because they share one pool.

The number of slots follows from the number of cores. Only the 16-core row was measured. The other rows are calculated.

| Cores | `shared`: slots, of which kept free for pushes | `agents`: slots, of which kept free for pushes |
| ---: | ---: | ---: |
| 8 | 6, 1 | 7, 1 |
| 10 | 7, 1 | 9, 1 |
| 12 | 9, 1 | 11, 1 |
| **16** | **12, 2** | **15, 2** |
| 24 | 18, 2 | 23, 2 |

## Turn it on and choose a profile

Turn the pool on for a repository in its `harness.config.json`:

```json
{
	"slots": "on"
}
```

Choose the profile for all your repositories. You can do this in any folder:

```bash
hancrafted slot init
```

The command asks for a profile and writes it to `~/.config/hancrafted/config.json`. Without this file, the profile is `shared`. Run the command again to change your choice.

In a script, name the profile:

```bash
hancrafted slot init --profile=agents
```

Add `--check` to see the change without writing it. The command changes only `slotProfile` and keeps your other settings. It writes the file again as formatted JSON. It does not turn the pool on.

To override the files for one command, use the environment:

```bash
HANCRAFTED_SLOTS=on HANCRAFTED_SLOT_PROFILE=shared hancrafted verify all
```

The first rule that applies decides whether the pool is on:

1. On Windows, the pool is off.
2. `HANCRAFTED_SLOTS=on` or `HANCRAFTED_SLOTS=off` decides.
3. When `CI` is set, the pool is off.
4. `slots` in `harness.config.json` decides.
5. Otherwise, the pool is off.

> [!NOTE]
> Rule 3 means that a green CI run says nothing about the pool.

## Change a profile or add one

Nothing in a profile is fixed. `slotProfiles` in `~/.config/hancrafted/config.json` changes a built-in profile or adds a new one. A new profile takes every field that you leave out from `shared`.

```json
{
	"slotProfile": "quiet",
	"slotProfiles": {
		"quiet": { "cpuPercent": 50 }
	}
}
```

| Field | `shared` | `agents` | Effect |
| --- | ---: | ---: | --- |
| `cpuPercent` | 75 | 100 | Share of the cores that become slots. At least one core always stays outside the pool. |
| `pushReserve` | 2 | 2 | Slots kept free for `verify push`. The pool never keeps more than a sixth of its slots free. |
| `toolMaximum` | 2 | 2 | Most slots that a tool step, such as lint, asks for. |
| `testMinimum` | 3 | 3 | Fewest slots that a test step starts with. |
| `testMaximum` | 4 | 4 | Most slots that a test step asks for. |

A wrong value or a broken file never fails a gate. The pool ignores it, and `hancrafted slot` names it.

## See who holds slots

Run the status command in a checkout where the pool is on:

```bash
hancrafted slot
```

`hancrafted verify --status` prints the same. Where `slots` is off, both say that the pool is off, even if gates of other repositories hold slots.

An idle pool on a 16-core machine prints:

```text
slot pool: 0 of 12 cpu slots held, 2 kept free for pushes
holding: nothing
waiting: nobody
slot profile: shared: cpuPercent 75, pushReserve 2, toolMaximum 2, testMinimum 3, testMaximum 4
slot settings: /Users/you/.config/hancrafted/config.json (not found, using defaults)
```

When gates run, each holder and each waiter gets one line with its CPU slots, its step and its worktree.

## Watch the pool live

In a checkout of this repository, start the monitor and open the address that it prints:

```bash
npm run monitor
```

The page updates every second. It shows who holds slots and who waits, the last 10 minutes, and how many cores are busy. It also lists the checkouts that run gate tools, so you can see one that uses the CPU without holding slots. A check that runs in a temporary copy of a commit appears as `hook snapshot`.

The monitor only reads the shared state and is reachable only from this machine. It uses port 4517. Set `PORT` to choose another one.

## Settings

| Setting | Where | Default | Effect |
| --- | --- | --- | --- |
| `slots` | `harness.config.json` | `"off"` | Turns the pool on or off for the repository. |
| `slotProfile` | `~/.config/hancrafted/config.json` | `"shared"` | Chooses the profile for all your repositories. |
| `slotProfiles` | `~/.config/hancrafted/config.json` | not set | Changes or adds profiles. |
| `HANCRAFTED_SLOTS` | environment | not set | `on` or `off`. Overrides the file and `CI`. |
| `HANCRAFTED_SLOT_PROFILE` | environment | not set | Overrides `slotProfile`. |
| `HANCRAFTED_CPU_SLOTS` | environment | from the profile | Sets the number of slots. Use the same value in every process that shares the pool. |
| `XDG_CONFIG_HOME` | environment | `~/.config` | Moves your settings file to `$XDG_CONFIG_HOME/hancrafted/config.json`. |
| `HANCRAFTED_STATE_DIRECTORY` | environment | user cache folder | Moves the shared state. Processes with different folders do not share a pool. |
