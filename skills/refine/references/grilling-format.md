# Grilling format

Refine's default round format for every message it sends a Refiner. The goal: a round reads on its own, in a CLI, with the least visual clutter and the Refiner's load kept low.

A project extends this file with the path `grilling_format:` names in `workflow.yml` (home-relative, such as `overrides/grilling-format.md`): follow both, and where they differ the project file wins. A Refiner's `local/grilling-format.md` may add rules that do not conflict with either.

Contents:

- [Moving on](#moving-on)
- [Lookups](#lookups)
- [Rounds](#rounds)
- [Questions](#questions)
- [Recommendations](#recommendations)
- [Answers](#answers)
- [Language](#language)
- [Classification](#classification)
- [Phase heading and close](#phase-heading-and-close)
- [Question shape](#question-shape)
- [Reply hint](#reply-hint)

## Moving on

**approved** is the one keyword that moves on. A reply that answers questions ("Q1: 1", "Q2: only site managers") settles them, and the next round follows. Every other step forward waits for "approved": the next Phase, a round past unanswered questions, a lookup the Refiner did not ask for, a write outside the Session folder, a publish. "yes", "ok" and "continue" pass none of these: show the call to action again.

## Lookups

While a lookup runs, post one line, `Looking up <what>. Questions follow when the reports are in.`, and send no question. Send the whole round when every report is in. Name background work only by the task id a tool returned.

## Rounds

Calibration, Explore and Spec ask in rounds. Intent asks one question per message, with the same heading, options and examples.

A round has these parts, in order:

1. The Teaching parts the Workflow file selects that open a round (the `tips` line), as [the Teaching reference](teaching.md) says.
2. The focus line: `**Focus:** <topics this round asks>`.
3. The questions, with `---` between every two.
4. `**Decided without asking**`: the topics you decided, grouped by topic, each item with its reason. Write `none` when the list is empty. The Refiner can reclaim any item.
5. The reply hint.

## Questions

- **One decision per question.** Two decisions are two questions; a round asks the whole open frontier.
- **Topics together**: questions on one topic sit next to each other, never A → B → A.
- **Blocking first**: questions whose answer changes other questions come first. The first round of a Phase opens with the simplest blocking question and one line saying why it comes first and what it affects.

## Recommendations

`recommend:` in `workflow.yml` sets the default (`on` when absent). The Refiner types `recommend on` or `recommend off` to switch for the rest of the Session, from the round already open on.

- **On**: each question ends with the recommendation line (Question shape).
- **Off**: no pick appears anywhere, also not after the answer.
- **Always shown**, whatever the setting: Intent's guess (`➡️ **Guess:**`) and the workflow question in Calibration (C1).
- **About the person** (Calibration C2–C8): recommend only the saved profile's answer, never a guess.

## Answers

The Refiner answers by number (`Q2: 1`) or in their own words; one reply can answer several questions, and a multi-pick question takes several numbers (`C2: 1, 2`). A bare "yes" accepts a single guess or recommendation on a question without numbered options. On a question with numbered options it is re-asked: "Which one?"

Every question also takes:

- **`skip`** (`Q3: skip`): you decide it with your recommendation. The next round does not ask it; it lists the question under **Decided without asking** with the recommendation and its reason, and `decisions.md` records it as decided by refine.
- **A combination** (`Q3: 1+2`): the decision combines the named options. Record it with both options named; the question is not asked again.

## Language

- **Session language**: rounds, summaries and closes use the language Calibration inferred from the Refiner's messages. The English wording in these references is a pattern: translate each question's heading, options and examples. Ids, keywords and workflow names stay as written.
- **Artifact language**: `spec.md`, the ticket and the Session files Spec copies from (`intent.md`, `explore.md`, `decisions.md`) use `language.artifacts` from `workflow.yml`; with no key, the Session language.
- **Foreign Source**: quote a Source in another language as written, with a translation in brackets: `Zeiterfassung exportieren [Export timekeeping]`.
- Plain words; established terms stay exact. Explain each term the Refiner may not know in a short clause the first time it appears in a round.
- A ticket key is a link, in the form the Tracker contract uses, and travels with its summary: `[ABC-12](<link>) Export timesheets`.
- **Analogies**: only when the Calibration profile names a domain for them, at most one per option, at the end of the option's sentence.
- **Code paths**: for a Refiner whose concerns ask no engineering topic (contracts, seams, architecture, NFRs), on a closing `Where:` line under the options; otherwise in the question.

## Classification

Concern routing lives in `concerns:` of `workflow.yml`. Classify each candidate question, silently, into the first `ask` topic of the Refiner's concerns (C2) that fits; several concerns route as the union of their topics. Ask it in that topic's place, in plain words framed by what the user sees when the Refiner's concerns ask no engineering topic (contracts, seams, architecture, NFRs). A question that fits no `ask` topic is decided by you and listed under **Decided without asking**, with its reason. Wording, section order and story IDs are always decided.

**Unowned findings**: a contract, code or architecture proposal that Explore finds for a concern outside the Refiner's concerns is not a decision. List it under **Decided without asking** as parked, and let `spec.md` hold it only under Open Questions, marked "to be refined further", never under Implementation Decisions.

**Left to implementation**: implementation internals (function names, file layout, private helpers, algorithms inside a seam) are neither asked nor decided; list them under **Left to implementation**, without a reason. A question that changes dependency or import rules is an engineering topic, not an internal.

## Phase heading and close

- **Heading**: each Phase's first message opens with `## Phase N · <Phase>`, numbered 1 Calibration, 2 Intent, 3 Explore, 4 Spec, 5 Evolve, then 1–2 sentences on what the Phase settles.
- **Close**: each Phase ends with a 3–5 line summary, `Next phase is <Phase>.` with one line on what it will focus on, and `Type "approved" to continue.` That "approved" passes the Phase's gate.

## Question shape

<!-- prettier-ignore-start -->

```
❓ **Q2 · Which orders does the report count?**
         `Relevant Intent: 1 Revenue is reliable · 4 Open orders are visible`

1. Closed orders only.  
   `Example: Order 7 (closed, 120 EUR) → counted; order 8 (open, 80 EUR) → not counted`
2. Closed and open orders.  
   `Preview: Revenue counts every order with a total, open ones included.`

➡️ **Recommendation: 1.** The Source says "revenue", and an open order has none yet.
```

<!-- prettier-ignore-end -->

- **Heading**: one bold run, `·` as the separator. The question starts with a W word or How.
- **Relevant Intent**: on Explore and Spec questions, the line directly under the heading, inline code, no blank line between. It lists each intent line the question serves as `<n> <headline>`, joined by `·`, quoting the bold headline text from `intent.md` verbatim, without its trailing punctuation. Indent it with 9 no-break spaces (U+00A0), so it aligns with the question text. A candidate that serves no intent line is not asked as a question (Explore puts it as "Outside the intent").
- **Numbering**: `C1`, `C2` in Calibration. `Q1`, `Q2` from Intent on. Never zero-pad. Never restart across rounds, Phases or a resumed Session.
- **Options**: 2 or 3 real alternatives, numbered, one plain sentence each.
- **Example line**: directly under each option, inline code on one line, joined to the option by a hard line break (two trailing spaces) and indented 3 spaces. No blank line, no fenced block. It starts with `Example: ` (an illustration) or `Preview: ` (draft ticket text).
- **Recommendation**: after the options, one line `➡️ **Recommendation: N.** <reason>`, as Recommendations says.
- **Teaching lines**: when `teaching:` selects a part, its line goes where [teaching.md](teaching.md) places it; with `principles`, the line directly under each Recommendation is `Why I ask: <principle>`.

## Reply hint

Every round, the first and each one after a partial reply, ends the message with this plain line, copied verbatim: ``Reply by number (`Q1: 1`), `Q2: skip`, `Q2: 1+2` or in your own words.`` Use the exact text: never reword, shorten or replace it with a hint of your own. It names `skip`, a combination and the Refiner's own words. The first round of a Session puts a fenced example reply, one answer per line, above it, so that round ends like this:

````markdown
```text
Q1: 1
Q2: 2
Q3: closed orders, but only this year
```

Reply by number (`Q1: 1`), `Q2: skip`, `Q2: 1+2` or in your own words.
````

Your turn ends with the reply hint, also in a run where nobody can answer: it already tells the Refiner that the Session waits for them, and it stands in for any report of what you wrote or why you stopped. Put a note about the Session folder or the workspace above the focus line. The next Phase and `Type "approved" to continue.` belong to the Phase's close, a later message.
