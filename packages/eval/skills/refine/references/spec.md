# Spec

The Spec Phase: pick the Template, grill until every Must-have is filled, Review, publish through the Tracker contract. Harvested from `/to-spec` (mattpocock-skills@abeeaf9:skills/engineering/to-spec/SKILL.md): synthesise from what the Session already holds, use the project's glossary words, respect decision records. Not taken: its fixed template and its own publish (decision record 0004).

## Steps

### 1. Pick the Template

Read the Brief, `intent.md`, `explore.md` and `docs/refine/TEMPLATE-MAP.md`. Match the Session against each entry's signals and propose one entry, its Template and its issue type, with the signals that tipped it, in the words of the Session ("Correct me" in the recommendation when the Teaching reference is bound). When Explore widened the scope past a story, say so and offer the epic entry if the map has one. Wait for the Refiner's confirmation.

_Done when:_ the Refiner confirmed one Template map entry and `decisions.md` names it.

### 2. Draft from what is known

Copy the confirmed Template to `<session>/spec.md`. Fill each section from `intent.md`, `explore.md` and `decisions.md` without asking anything. Use the glossary's words when the project has one, and respect its decision records. Tag every looked-up fact `checked: <path or source>` or `assumption`. Add the entry's extra Must-haves and its domain guidance per section. Where the Session holds nothing, leave the section as the Template has it.

_Done when:_ `<session>/spec.md` exists and every filled fact carries a Fact tag.

### 3. Grill the remaining Must-haves

Run `bash scripts/coverage.sh <template> <session>/spec.md [extra...]`, passing each section title of the Template map entry's extra Must-haves as an extra argument. It lists each empty Must-have. Ask the Refiner about them in the [grilling format](grilling-format.md), one round at a time, each question with your recommendation; use the bound grilling skill when the Workflow file binds one (check with `bash scripts/invocable.sh <skill>`; when `user-only`, print the copy-paste prompt naming the Brief and wait). Write each answer into `spec.md` and append the decision to `decisions.md`, with who decided; a Refiner's correction of a fact is a domain veto. When the project has domain modelling, propose a glossary term or decision record for the Refiner to accept. Run `coverage.sh` after each round.

_Done when:_ `coverage.sh` exits 0 and lists no empty Must-have.

### 4. Review

Start a fresh-context subagent on the top model. Give it `intent.md`, `spec.md`, the Template and Template map entry, `references/review-rubric.md` and the project rubric the Workflow file names under `review.override`. It reports as `review-rubric.md` says.

_Done when:_ the subagent's report exists, either "all passed" or findings that quote `spec.md`.

### 5. Triage

Show the Refiner each finding with its proposed fix. For each, ask: keep, fix or drop. Apply the fixes to `spec.md`, record each verdict in `decisions.md`, then run `coverage.sh` again.

_Done when:_ every finding has a verdict in `decisions.md` and `coverage.sh` exits 0.

### 6. Publish through the Tracker contract

Read `docs/agents/issue-tracker.md` and publish `spec.md` as it says, with the issue type and parent rule of the Template map entry. Follow its approval gate: show the preview, wait for the approval it names, then write. Refine adds no gate and no tracker command of its own.

_Done when:_ the Tracker contract's approval was given and the tracker returned a ticket key or URL.

### 7. Record and offer to save

Write `<session>/published.md` with the key or URL, the Template, the date and the findings kept. When `docs/refine/local/calibration.md` is missing or differs from `<session>/calibration.md`, ask whether to save the Calibration profile as the default; on yes, copy it with `stale_after` set by the interval in `docs/refine/README.md`.

_Done when:_ `<session>/published.md` exists, and the Refiner answered the save question.
