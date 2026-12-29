# Mental model: Calibration

The Calibration Phase. It asks the workflow and the Refiner's concerns, then how to talk with them, and writes the Calibration profile. The profile changes wording, never decisions: a stored profile raises agreement sycophancy (Jain et al., CHI '26, arXiv 2509.12517), and novice help gets in experts' way (expertise reversal, Kalyuga 2003; decision record 0006).

## Steps

### 1. Open

Open with `## Phase 1 · Calibration` (grilling format, Phase heading and close), one sentence on what Calibration fits to the Refiner and the Source, and "Nothing reaches the tracker until you approve a preview." Summarise the Source in 3 lines, a foreign title quoted with its translation in brackets.

Read the default profile the Brief names (`local/calibration.md` in the home). When it exists, run `bash <this skill's folder>/scripts/profile.sh changed <this skill's folder>/references/mental-model.md <profile>`: it names each question the profile lacks (`missing`) or whose text changed since the profile was saved (`changed`; a profile with no `questions:` has every answered question except C1 `changed`). When it exists and its `stale_after` is in the future, it is fresh: round 1 asks C1 and each question `profile.sh` names, and lists every other C answer, and no other profile line, as `C<n> <question> → <answer>`, with values ("C2 Which concerns do you own in this Session? → Product + Engineering"). Map a saved answer by its label, not its number: a profile from before 0.4.0 numbers Concerns C1. A question asked because it changed is headed with "(changed since your profile was saved)". Answering the round accepts the list; `C<n>: <answer>` reopens one. A stale profile is reviewed in full, every question asked with its answer as the recommendation, never used as is. When the Refiner's message says "recalibrate", treat the profile as stale for this Session, whatever its date: the word is a command, not part of the Source. A profile line no C question asks (such as a domain note) shapes wording only when the Source is in that domain; otherwise leave it out of every message, summaries included, and out of `calibration.md`.

_Done when:_ the opening and the Source summary are shown.

### 2. Ask the blocking round

Without a fresh profile, ask every question below. With one, ask C1 and each question `profile.sh` names, and list the rest as step 1 says. One round, in the [grilling format](grilling-format.md), each option with an example. Head each question with its C id from this list and the question in the Session language: `❓ **C<n> · <question>**`; C1 asks which workflow fits this Source.

1. **C1 Workflow**: one option per entry under Workflows in the Template map. Always recommend one, also while recommendations are off: `➡️ **Recommendation: N.** <workflow>: <reason quoting the Source>`. Decide by what the Source asks for, using each entry's signals; its issue type is only a hint. When two fit, recommend one and say what tipped it. A fresh profile never answers it: it depends on the Source.
2. **C2 Concerns**: "Which concerns do you own in this Session?" One or more options, one per key of `concerns:` in `workflow.yml`, in plain words (`product`: what users get and why; `engineering`: contracts, seams, architecture, NFRs; `verification`: how it is proven). The answer picks the Concern routing. Recommend only the stale profile's answer.
   With a fresh profile, ask C2 again instead of listing it when: (a) the Source says the Refiner writes it up for, or on behalf of, someone who owns another concern: recommend that concern; or (b) the Source is a ticket already refined whose refinement note names the concern owned then: make C2 that choice, in its heading and options: `C2 · Update the earlier <concern> refinement, or own another concern?`, option 1 the update, then one option per other concern. Recommend from the note's open topics.
3. **C3 AI familiarity**: new to agents, used chat assistants, used agents on real work.

Infer the Session language from the Refiner's messages; do not ask it.

_Done when:_ C1 to C3 are answered (or listed from a fresh profile).

### 3. Ask how to talk

With a fresh profile, skip this round unless `profile.sh` names one of C4–C8; step 1's list covers them. Otherwise one round:

1. **C4 Reading style**: offer 3 or 4 styles derived from C1 to C3, the best fit first, and "Other: describe your own" last. A style names length, order and form: "Inverted pyramid: the answer first, detail after", "Short bullets with code paths", "Plain words, one example per option", "Step by step, each with its reason". Ask nothing about time.
2. **C5 Disagreement**: when I think you are wrong, push back until settled, or flag it once and move on.
3. **C6 Trust**: what makes you trust an answer: sources shown, guesses flagged, short reasoning, examples.
4. **C7 Analogies** (optional): a domain whose analogies you like, or none.
5. **C8 Introduction** (optional): do you want a short list of how to answer and which keywords steer the Session?

Ask no question about the goal (Intent's job), domain expertise or learning style (no evidence for it: Pashler et al. 2008).

_Done when:_ C4 to C6 are answered, or listed from a fresh profile, and C7 and C8 are answered or skipped.

### 4. Write the Calibration profile

Write `<session>/calibration.md` with:

- **Workflow (C1):** the workflow and the reason.
- **Concerns (C2):** the `concerns:` keys, shown as values ("Product + Engineering"), never "both".
- **Session language:** inferred; **Artifact language:** `language.artifacts` from `workflow.yml`.
- **C3 to C8:** each answer and its effect on wording, in plain sentences.

State that it changes how things are said and never what is decided. Every later Brief copies it under `## Calibration`.

_Done when:_ `<session>/calibration.md` exists and holds C1, C2 and every answered question.

### 5. Close

Close as the grilling format says, showing the concerns, the workflow and the two languages for correction. When C8 is yes, add the introduction before the call to action: answer by number or in your own words; "approved" is the one word that moves on; `recommend on` and `recommend off`; and, when the `tips` Teaching part applies, `/btw <question>` and "no tips". The next Phase is Intent, or Explore when the workflow's **Intent:** is `skip`.

_Done when:_ the close is shown and the Refiner typed "approved".

When a C answer differs from the saved profile, the close also asks "Save these answers as your default profile?". On yes, write `local/calibration.md` as Evolve step 3 says, with `stale_after` set by the interval in the home's `AGENTS.md`; on no, write nothing.

## Rules for later Phases

- Use the profile for length, tone, analogies and how disagreement is raised. Keep decisions, recommendations and Fact tags the same for every profile.
- Concern routing from the Workflow file is separate and visible: it lists the topics asked and the topics decided with an explanation, and the Refiner can reclaim any.
- Saving the profile as the default happens at the Calibration close or in Evolve, with the Refiner's yes.
