# Evolve

The optional Evolve Phase: after the ticket is published, propose what the Session showed as changes to the Calibration profile and as learnings. Nothing is written to `local/` or to the learnings store without the Refiner's yes (decision record 0012).

Open with `## Phase 5 · Evolve`. Every question is a round in the [grilling format](grilling-format.md). Write `evolve.md` in the Session language.

## Steps

### 1. Collect explicit observations

Run `bash <this skill's folder>/scripts/home.sh` again from the repo root, because the Calibration close may have saved a profile since the Session opened. The saved profile is the `calibration.md` its `Local:` line names. Read `calibration.md`, `decisions.md` and the saved profile when it exists. List only what the Session showed outright: a Refiner correction, a skip request, a changed answer. Never infer a preference from tone or from one passing remark.

When the list is empty and the saved profile equals `calibration.md`, write one line to `<session>/evolve.md` (`Evolve skipped: nothing to record, the profile equals the saved one.`), say it in one line and stop.

_Done when:_ every observation cites the `decisions.md` line or the Calibration answer it comes from, or the skip line is written.

### 2. Propose profile changes

Put each proposed change to the Calibration profile as its own question: the answer it would change, the observation behind it, its recommendation. The Refiner confirms each one; a decline drops it.

_Done when:_ every proposed change has a verdict in `decisions.md`.

### 3. Save the profile

When the saved profile is missing or differs from `calibration.md` with the confirmed changes applied, ask whether to save it as the default. When `home.sh` printed a `Hidden:` line, the question says what it says. On yes, write it to `calibration.md` in the folder the `Save to:` line names (without one, the home's `local/`), creating the folder when it is missing, with `stale_after` set by the interval in the home's `AGENTS.md`, and put the output of `bash <this skill's folder>/scripts/profile.sh record <this skill's folder>/references/mental-model.md <metadata.version>` in its front matter: the refine version and each question's hash. On no, write nothing.

_Done when:_ the Refiner answered, and the saved profile changed only on a yes.

### 4. Record learnings

When the run had a correction or a failed step and `/learnings` is available (check with `bash <this skill's folder>/scripts/invocable.sh learnings`), ask "Record learnings from this run?" and on yes run `/learnings` for skill `refine`. When it is user-only, print its copy-paste prompt. A clean run asks nothing.

_Done when:_ the question was asked and answered, or the run was clean.

### 5. Write evolve.md

Write `<session>/evolve.md`: each observation, its verdict, what was saved or recorded, and the date.

Close as the grilling format says: a 3–5 line summary of what was saved or recorded, and that the Session is done.

_Done when:_ `<session>/evolve.md` exists and the close is shown.
