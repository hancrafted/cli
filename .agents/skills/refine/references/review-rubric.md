# Review rubric

The generic questions the Review subagent asks of `spec.md`. A project rubric named by `review.override` in the Workflow file adds to these.

## The questions

1. **Traces to intent.** Does every Problem Statement, Solution Description and User Story trace to a line of `intent.md`? Flag content the intent does not ask for, and any intent line the spec drops.
2. **Must-haves filled.** Is every Must-have of the chosen Template, and every extra Must-have of its Template map entry, answered with content, not a placeholder or "TBD"?
3. **Testable acceptance criteria.** Can each acceptance criterion be answered with yes or no by a test or an observation? Flag "works well", "fast" and any criterion with no observable result.
4. **Fact tags.** Does every looked-up fact carry `checked: <path or source>` or `assumption`? Flag an untagged fact, and a `checked:` whose source does not hold it.
5. **Owned open questions.** Does every open question name who answers it and by when, or say it is parked with the reason? Flag open questions no one owns.
6. **NFRs cover security and performance.** Do the NFRs state a position on security and on performance, even "no impact, because <reason>"?

## Steps

### 1. Review

Read `intent.md`, `spec.md`, the Template and the Template map entry. Answer each question for the draft; add the project rubric's questions after these.

_Done when:_ every question has a verdict.

### 2. Report findings

List one finding per failed question: the question number, the quoted passage, what is wrong and a proposed fix. List nothing for a passed question, and add no suggestion beside the findings: a change no question fails is not reported. Say "all passed" when none failed. Do not edit `spec.md`.

_Done when:_ each finding quotes `spec.md` and carries a question number, or the report says "all passed".
