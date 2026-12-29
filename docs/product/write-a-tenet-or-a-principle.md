---
title: Write a tenet or a principle
description: The form of a tenet in a vision and of a collaboration principle, with the questions that a principle must answer. Read it before you add or change one of them.
type: product
---

# Write a tenet or a principle

## Writing a tenet

In the three visions, a tenet is a level-three heading with its prefix, number
and name, such as `### PV-01 · Engineer for proof`. The prefixes are `PV` for
product, `SA` for software architecture and `IA` for information architecture.
Below the heading, write the rule in plain words, then an example where it helps.
Every agent reads the visions in every session, so keep a tenet short. `npm run gen:agents` refuses an
ID that two tenets share.

## Writing a collaboration principle

Use the prefix `PRIN`, a sequential two-digit number, an underscore,
and a short kebab-case name. Give each independent decision its own number.
Write the problem and solution in at most two short sentences each.
A non-specialist should understand why the work matters and how it helps.

Before adding or updating a principle, run
`hancrafted markdown query --intents principle-<slug>/SKILL.md` from
`skills/principles/`, replacing `<slug>` with the skill slug. The query
returns guidance for each section even before the file exists.

Write the problem and the solution.

1. **Problem.** What can go wrong when success depends on one person's
   or agent's skill, care, or memory?
2. **Solution.** What change to the way people and agents work together
   reduces that risk across domains?

In the [principles directory](../../skills/principles/), use `principle-<slug>` for the
folder and skill name. Set `user-invocable: false`. Describe when to apply
the skill in at most 1,024 characters. Name the decisions or failure modes
that distinguish it from neighbouring principles.

Use the full principle ID as the skill heading. Write Invariants and
Behaviour as separate numbered lists, each starting at 1. Both bind every
participant. Participants choose how to meet them.

1. **Invariants.** What can a mechanical check establish from the available
   inputs and results? State each checkable condition separately.
2. **Behaviour.** What choices must participants make when applying the
   principle? Describe what a reviewer could assess in a realistic scenario.
   Identify who can decide, which criteria matter, and what evidence to use.
3. **Example.** Optional. Include a familiar task when it clarifies the
   failure and how a participant prevents or detects it.

Link the skill directory from both `.agents/skills/` and `.claude/skills/`
using relative symlinks to the same source under `skills/principles/`.
[`docs/vision/principles.md`](../vision/principles.md) lists each principle by name and description, so run
`npm run gen:agents` after a change. Run `npm run check:skills` from the repository root
to check the [principle rules](../../skills/principles/markdown-harness.config.yaml).

Before you finish, try to satisfy the wording without reducing the risk. If a
completed form could pass in place of an actual decision, strengthen the
behaviour. Then try a different method in another domain. If it achieves
the same protection but fails the wording, remove the prescribed method.

Keep local rules such as retry limits in operating policies. Put instructions
for specific tools in implementation guides. Link to an existing principle
when it already states the obligation.
