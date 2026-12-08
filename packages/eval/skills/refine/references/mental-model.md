# Mental model: Calibration

The Calibration Phase. It asks how to talk with the Refiner and writes the Calibration profile. The profile changes wording, never decisions: a stored profile raises agreement sycophancy (Jain et al., CHI '26, arXiv 2509.12517), and novice help gets in experts' way (expertise reversal, Kalyuga 2003; decision record 0006).

## Steps

### 1. Start from the saved default

Read the saved default the Brief names (`docs/refine/local/calibration.md`). When it exists and its `stale_after` is in the future, show it and ask "still right?"; on yes, copy it to `<session>/calibration.md` and stop here. When stale or missing, go on. Read the Brief for the Source's language.

_Done when:_ `<session>/calibration.md` exists, or the Refiner said the saved profile is wrong.

### 2. Infer role and language

From the Source and the Refiner's messages, infer their role and the language they write in. Do not ask. Show both back in one line for correction.

_Done when:_ the Refiner confirmed or corrected the role and language.

### 3. Ask one round

Send one round in the [grilling format](grilling-format.md) with five questions, C1 to C5. Give each option an example. Recommend nothing on a question about the person:

1. **AI familiarity**: new to agents, used chat assistants, used agents on real work.
2. **Disagreement**: when I think you are wrong, push back, or flag it and move on.
3. **Trust**: what makes you trust an answer: sources shown, guesses flagged, short reasoning, examples.
4. **Reading habit and time**: how much you read per message, and how much time you have for this Session.
5. **Wording and analogies** (optional): a domain whose analogies you like, or none.

Ask no question about the goal (Intent's job), domain expertise or learning style (no evidence for it: Pashler et al. 2008).

_Done when:_ every question is answered or skipped (question 5 only).

### 4. Write the Calibration profile

Write `<session>/calibration.md` with role, language, the answers (question 5 is optional) and their effect on wording, in plain sentences. State that it changes how things are said and never what is decided. Every later Brief copies it under `## Calibration`.

_Done when:_ `<session>/calibration.md` exists and holds every answered question.

## Rules for later Phases

- Use the profile for length, tone, analogies and how disagreement is raised. Keep decisions, recommendations and Fact tags the same for every profile.
- Role routing from the Workflow file is separate and visible: it lists the topics asked and the topics decided with an explanation, and the Refiner can reclaim any.
- Saving the profile as the default happens at the end of Spec, with the Refiner's yes.
