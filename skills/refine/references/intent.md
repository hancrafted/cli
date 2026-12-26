# Intent

Refine's defaults for the Intent Phase: how the bound skill's messages look and how the Phase hands on. The bound skill (default `interview-me`) runs as written; this file sets the skip, the message shape, the ticket type and the close. When the skill is missing, run the interview yourself in the same shape.

## Steps

### 1. Skip when the workflow says so

When the Template map's entry for the workflow in `calibration.md` (C1) has **Intent:** `skip`, interview nobody. Write `<session>/intent.md`:

```markdown
Intent skipped: <workflow> (C1).

1. **<Headline 1>** — <Source summary line 1>
2. **<Headline 2>** — <Source summary line 2>
3. **<Headline 3>** — <Source summary line 3>
```

These numbered lines are the intent lines Explore's Relevant Intent lines name and Spec covers. Each starts with a bolded headline (about 40 characters, a guide) that names the line, with no punctuation inside the bold (`1. **Self-contained messages** — In a long Session …`). Open `## Phase 3 · Explore` in the same reply and say in one line that Intent was skipped. The "approved" that closed Calibration covers this transition. Start Explore with the available Retrieval locations.

_Done when:_ `intent.md` holds the skip line and numbered Source summary, and the reply opens Explore and shows its first question.

### 2. Interview

Open with `## Phase 2 · Intent`, then run the bound skill, each message in the [grilling format](grilling-format.md):

- **Hypothesis**: the skill's `HYPOTHESIS:` and `CONFIDENCE:` lines sit above the question, with the reason when confidence is below about 70%. After each answer they show the updated read.
- **Question**: one per message, under a `❓ **Qn · <title>**` heading, open-ended. Numbered options with inline `Example:` lines appear only when the Refiner chooses between real trade-offs.
- **Guess**: the skill's guess is the `➡️ **Guess:** <guess and reason>` line under every question, whatever `recommend` says. A bare "yes" accepts it.
- **Open for Explore**: a "how" question (a screen, a dialog, which modules, a default) is parked on this list, not asked.

When you need an answer, put the question and its Guess in the reply itself before waiting.

_Done when:_ the skill's stop test passed.

### 3. Ask the ticket type

Offer the Ticket types whose **Serves:** lists the workflow, numbered, one inline `Example:` line each. When exactly one serves it, decide it and list it under **Decided without asking**. Check the answer with `bash <this skill's folder>/scripts/serves.sh <home>/TEMPLATE-MAP.md "<workflow>" "<ticket type>"`. On exit 1, ask again, naming the ticket types it prints, and draft nothing. A claim about sprint size is an `assumption`. Record the ticket type in `decisions.md`.

_Done when:_ `serves.sh` exits 0 for the workflow and the ticket type, and `decisions.md` names it.

### 4. Close

The close takes the place of the skill's terminal turn. It shows the skill's restate as six numbered lines: 1 Outcome, 2 User, 3 Why now, 4 Success, 5 Constraint, 6 Out of scope. Each line starts with a bolded headline of about 40 characters (a guide) that a reader recognises without the rest, then the line: `1. **Self-contained messages** — In a long Session …`. The headline says what the line is about, not its label. Then the ticket type, the Open for Explore list, `Next phase is Explore.` and `Type "approved" to continue.`

"approved" is the skill's explicit yes and the Refiner's approval of the intent: write the six lines, headlines included, to `<session>/intent.md` under `## Intent (final)`, followed by the Open for Explore list. A correction is folded in and shown in a new close.

_Done when:_ `intent.md` holds the six numbered, headlined lines under `## Intent (final)` and the Refiner typed "approved".
