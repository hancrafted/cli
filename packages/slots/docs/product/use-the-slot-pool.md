---
title: Use the slot pool
description: How to turn the pool on or off, which slot profile to choose for a machine, every setting and environment variable, and the command that shows who holds slots.
type: product
---

# Use the slot pool

## Contents

- [Recommended settings](#recommended-settings)
- [Choose a profile, or turn the pool off](#choose-a-profile-or-turn-the-pool-off)
- [Change a profile or add one](#change-a-profile-or-add-one)
- [See who holds slots](#see-who-holds-slots)
- [Settings](#settings)

## Recommended settings

A **slot profile** is a named set of numbers that tells the pool how much of the machine to use. Choose the profile by who uses the machine:

| Who uses the machine | Setting | Why |
| --- | --- | --- |
| You work on it while agents run gates | nothing to set, or the profile `shared` | Leaves a quarter of the cores outside the pool. With 3 gates per repository, about 7 of 16 cores stayed idle. |
| Only agents use it | profile `agents` | Uses all cores but one. With 3 gates per repository, it was as fast as no pool. |
| One gate at a time | `slots.enabled: false` | Nothing competes for the CPU, and a single gate is about 5% faster. |
| CI | nothing to set | The pool turns itself off when `CI` is set. |

The pool is on by default, with the profile `shared`. `slots.enabled` is a setting of each repository. The profile is your own setting and applies to all your repositories, because they share one pool. A repository whose config names a profile is refused.

The number of slots follows from the number of cores. Only the 16-core row was measured. The other rows are calculated.

| Cores | `shared`: slots, of which kept free for pushes | `agents`: slots, of which kept free for pushes |
| ---: | ---: | ---: |
| 8 | 6, 1 | 7, 1 |
| 10 | 7, 1 | 9, 1 |
| 12 | 9, 1 | 11, 1 |
| **16** | **12, 2** | **15, 2** |
| 24 | 18, 2 | 23, 2 |

## Choose a profile, or turn the pool off

Choose the profile for all your repositories. You can do this in any folder:

```bash
hancrafted slot init
```

The command asks for a profile and writes it to `~/.config/hancrafted/hancrafted.config.yaml`. Without this file, the profile is `shared`. Run the command again to change your choice.

In a script, name the profile:

```bash
hancrafted slot init --profile=agents
```

Add `--check` to see the change without writing it. The command then ends with exit code 1 when a change is due. The command changes only `slots.profile` and keeps your other settings and your comments. When the `slots` section of the file has a fault, the command names the line and changes nothing.

Turn the pool off for a repository in its `hancrafted.config.yaml`:

```yaml
slots:
  enabled: false
```

To override the files for one command, use the environment:

```bash
HANCRAFTED_SLOTS=on HANCRAFTED_SLOT_PROFILE=shared hancrafted verify all
```

The first rule that applies decides whether the pool is on:

1. On Windows, the pool is off.
2. `HANCRAFTED_SLOTS=on` or `HANCRAFTED_SLOTS=off` decides.
3. When `CI` is set, the pool is off.
4. `slots.enabled` in `hancrafted.config.yaml` of the repository decides.
5. Otherwise, the pool is on.

Where these rules turn the pool on but it cannot write its state folder, it is off for that call. The command says so on stderr:

```text
! the slot pool is off for this call, because it cannot write /Users/you/Library/Caches/hancrafted/slots (EACCES: permission denied)
```

> [!NOTE]
> Rule 3 means that a green CI run says nothing about the pool.

## Change a profile or add one

Nothing in a profile is fixed. `slots.profiles` in `~/.config/hancrafted/hancrafted.config.yaml` changes a built-in profile or adds a new one. A new profile takes every field that you leave out from `shared`.

```yaml
slots:
  profile: quiet
  profiles:
    quiet:
      cpuPercent: 50
```

| Field | `shared` | `agents` | Effect |
| --- | ---: | ---: | --- |
| `cpuPercent` | 75 | 100 | Share of the cores that become slots. At least one core always stays outside the pool. |
| `pushReserveSlots` | 2 | 2 | Slots kept free for `verify push`. The pool never keeps more than a sixth of its slots free. |
| `maxToolSlots` | 2 | 2 | Most slots that a tool step, such as lint, asks for. |
| `minTestSlots` | 3 | 3 | Fewest slots that a test step starts with. A smaller pool lowers it, and the run says so. |
| `maxTestSlots` | 4 | 4 | Most slots that a test step asks for. |

A wrong value or a broken file never fails a gate. The pool ignores it, and `hancrafted slot` names it.

## See who holds slots

Run the status command in a checkout where the pool is on:

```bash
hancrafted slot
```

`hancrafted verify --status` prints the same. Where the pool is off, both say that the pool is off, even if gates of other repositories hold slots.

An idle pool on a 16-core machine prints:

```text
slot pool: 0 of 12 cpu slots held, 2 kept free for pushes
holding: nothing
waiting: nobody
slot profile: shared: cpuPercent 75, pushReserveSlots 2, maxToolSlots 2, minTestSlots 3, maxTestSlots 4
slot settings: /Users/you/.config/hancrafted/hancrafted.config.yaml (not found, using defaults)
```

When gates run, each holder and each waiter gets one line with its CPU slots, its step and its worktree.

## Settings

| Setting | Where | Default | Effect |
| --- | --- | --- | --- |
| `slots.enabled` | `hancrafted.config.yaml` of the repository | `true` | Turns the pool on or off for the repository. |
| `slots.profile` | `~/.config/hancrafted/hancrafted.config.yaml` | `shared` | Chooses the profile for all your repositories. |
| `slots.profiles` | `~/.config/hancrafted/hancrafted.config.yaml` | `shared` and `agents` | Changes or adds profiles. |
| `HANCRAFTED_SLOTS` | environment | not set | `on` or `off`. Overrides the config and `CI`. |
| `HANCRAFTED_SLOT_PROFILE` | environment | not set | Overrides `slots.profile`. |
| `HANCRAFTED_CPU_SLOTS` | environment | from the profile | Sets the number of slots. Use the same value in every process that shares the pool. |
| `XDG_CONFIG_HOME` | environment | `~/.config` | Moves your settings file to `$XDG_CONFIG_HOME/hancrafted/hancrafted.config.yaml`. |
| `HANCRAFTED_STATE_DIRECTORY` | environment | user cache folder | Moves the shared state. Processes with different folders do not share a pool. |
