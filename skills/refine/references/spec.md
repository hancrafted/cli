# Spec

The Spec Phase: take the Template from the Session, grill until every Must-have is filled and every intent line is covered, Review, publish through the Tracker contract. Harvested from `/to-spec` (mattpocock-skills@abeeaf9:skills/engineering/to-spec/SKILL.md): synthesise from what the Session already holds, use the project's glossary words, respect decision records (read only). Not taken: its fixed template and its own publish (decision record 0004).

Open with `## Phase 4 · Spec`. Every question is a round in the [grilling format](grilling-format.md). Write `spec.md` in the artifact language.

## Steps

### 1. Take the Template from the Session

Read the Brief, `intent.md`, `explore.md`, `decisions.md` and the home's `TEMPLATE-MAP.md`. The workflow comes from `calibration.md` (C1), the ticket type from `decisions.md`; do not re-guess them from signals. When Intent was skipped, the ticket type is not yet chosen: offer the ticket types that serve the workflow in the first round, or decide it when only one does. Check the pair with `bash <this skill's folder>/scripts/serves.sh <home>/TEMPLATE-MAP.md "<workflow>" "<ticket type>"`; on exit 1, ask again and draft nothing. When Explore widened the scope past the ticket type (a Story that became several), say so and offer a ticket type that fits.

The Template is the ticket type's Template path. The extra Must-haves are the workflow's plus the ticket type's. List the pair under **Decided without asking** in the first round, with its reason; left uncontested, it is the Refiner's confirmation.

_Done when:_ `serves.sh` exits 0 and `decisions.md` names the workflow, the ticket type and the Template.

### 2. Update or new

Skip this step when `source.md` holds an idea and no ticket. Draft nothing before the Refiner answers it.

When `source.md` holds an existing ticket, the first round opens with **update or new**: update this ticket or create a new one, recommending update, because the ticket is the documentation. A new ticket skips the rest of this step.

An update takes its route from the ticket and its parent from the ticket as it stands, and asks neither. It asks the **section choices** in that first round: for every section of the ticket's current description, one question with exactly three options, `1. Keep`, `2. Replace`, `3. Move to Previous refinement`. Recommend keep for every section whose text stays true and complete once the change ships. Recommend replace or move only for a section that the `## Focus`, a fold-in, a decision or a checked intent line makes wrong or incomplete, and name which one in the reason. Intent lines 2 (User) and 3 (Why now) are context: a new user or a new pain in them leaves a Problem Statement that is still true on keep.

- A kept section stays as the ticket has it, word for word.
- A replaced section takes the new text.
- A moved section takes the new text, and its old text lands verbatim under `## Previous refinement`, the last section of `spec.md`, below any text already there, headed by its section title. Old text the Refiner wants to retain is a move, and it appears nowhere else in `spec.md`.

Write each choice into `decisions.md`.

_Done when:_ the Refiner chose update or new, and on an update every section of the current description has a recorded keep, replace or move.

### 3. Draft from what is known

Copy the Template to `<session>/spec.md`. On an update, apply step 2's recorded choices to the sections they name. Fill each section from `intent.md`, `explore.md` and `decisions.md` without asking anything. Read the glossary and decision records only when `workflow.yml` names them as Retrieval locations; use their words and respect them. Never propose or write changes to them. Tag every looked-up fact `checked: <path or source>` or `assumption`. Add the extra Must-haves and the ticket type's domain guidance per section. A finding of a concern outside the Refiner's concerns (`calibration.md` C2), such as a contract or code proposal, goes only under Open Questions as a non-blocking item marked "to be refined further", and Implementation Decisions holds no claim from it. Where the Session holds nothing, leave the section as the Template has it. On an update (step 3), fill each section from the ticket's current description in `source.md` and change only what `## Focus`, the fold-ins, the comments and the Refiner's answers change. An acceptance criterion needs an observable check that `explore.md` or `decisions.md` gives: restating an intent line covers nothing.

_Done when:_ `<session>/spec.md` exists and every filled fact carries a Fact tag.

### 4. Grill route, parent and the remaining Must-haves

Unless step 2 settled them, the first round asks the **route** (how the ticket reaches the tracker, from the Tracker contract) and the **parent** (from the ticket type's parent rule). Then ask, in this order, until each has content:

1. The extra Must-haves.
2. The **test seam**, under the Template's test section: the level where a test proves the change. For a Refiner whose concerns in `concerns:` do not list seams under `ask`, decide it with the reason; otherwise ask.
3. When the Refiner owns `verification`, a **proof layer** per acceptance criterion under the Template's test section, from the trust pyramid (codebase, static analysis, verification, prose, human review). A missing proof tool becomes a Story that uses `/create-verification-skill` or `/create-formal-verification-skill` (pstack).
4. For an Epic, the **Stories** (see below).
5. Every **uncovered intent line**, by the coverage rules below: a line the Session gives nothing to cover is a question naming the line, never an acceptance criterion you invent.
6. Every empty Must-have section or item. Before the first round, list them with `bash <this skill's folder>/scripts/coverage.sh <template> <session>/spec.md [extra...]`, passing each extra Must-have section title as an extra argument.

Use the bound grilling skill when the Workflow file binds one (check with `bash <this skill's folder>/scripts/invocable.sh <skill>`; when `user-only`, print the copy-paste prompt naming the Brief and wait). Write each answer into `spec.md` and append the decision to `decisions.md`, with who decided; a Refiner's correction of a fact is a domain veto. Run `coverage.sh` after each round.

Send any open questions and wait for the Refiner's answers before Review. Approval of Explore does not answer questions in Spec.

**Epic Stories.** Each Story is a vertical slice, verifiable on its own, sized for one fresh context window, prefactoring first, with blocking edges. Show the breakdown as a numbered list: title, blocked by, what it delivers, acceptance criteria. Iterate in rounds until the Refiner approves it, before the preview (`/to-tickets` "quiz the breakdown").

Check coverage per intent line before the first round, so its questions join that round's open frontier; an uncovered line is a question, not a close:

- Outcome (1) and Success (4): at least one acceptance criterion each.
- Constraint (5): an acceptance criterion or a Dependency.
- Out of scope (6): the Out of Scope section.
- User (2) and Why now (3): context only, not checked.
- A skipped Intent: every Source summary line has at least one expected result.

Check the stated outcome itself. A check that a feature works does not cover a Success line about how users behave after release.

_Done when:_ the route and the parent are decided, `coverage.sh` exits 0, and every checked intent line is covered.

### 5. Review

Dispatch a fresh-context Review subagent on the `top` tier, naming `models.top` from `workflow.yml` in the dispatch. Give it `intent.md`, `explore.md`, `decisions.md`, `spec.md`, the Template and both Template map entries, `references/review-rubric.md` and the project rubric `review.override` names (inline, or a home-relative path). Name also every source that a `checked:` tag in `spec.md` cites, and let it open any other file it needs to confirm a fact: never tell it to read only the listed files. It reports as `review-rubric.md` says.

_Done when:_ the subagent's report exists, either "all passed" or findings that quote `spec.md`.

### 6. Triage

Put each finding of the report to the Refiner as a question in a round, with its proposed fix: keep, fix or drop. Under its `Q<n>` heading, each question's body names the finding's rubric question by number and title (`Rubric 3 · Testable acceptance criteria`) and quotes the passage of `spec.md` verbatim, as the report quoted it. Triage only the report's findings: add none of your own, and relay nothing else from the report. On "all passed" there is nothing to triage. Apply the fixes to `spec.md`, record each verdict in `decisions.md`, then run `coverage.sh` again.

_Done when:_ every finding has a verdict in `decisions.md` and `coverage.sh` exits 0.

### 7. Close and publish through the Tracker contract

The close shows the coverage (each checked intent line with what covers it) and the full approval preview the Tracker contract names, with the ticket type's issue type and parent.

An update's preview names the ticket it updates and holds two blocks: **Before**, the description as the ticket stands, quoted verbatim, and **After**, the description that will replace it with each section marked kept, replaced or moved, in full.

The close's last line is `Type "approved" to continue.` Only "approved" approves: publish what the preview shows, as `docs/agents/issue-tracker.md` says, with no second preview. An update goes through the Tracker contract's **Update an issue**: the comments stay and no new ticket is created. When anything changed since the preview, show it again with the same call to action. Refine adds no tracker command of its own.

_Done when:_ the Refiner typed "approved" on the current preview and the tracker returned a ticket key or URL (an update returns the ticket's own key).

### 8. Record

Write `<session>/published.md` with the key or URL, the workflow, the ticket type, the Template, the date and the findings kept.

Then close with `Next phase is Evolve.` (optional, [evolve.md](evolve.md)), one line on its focus, and `Type "approved" to continue.`

_Done when:_ `<session>/published.md` exists.
