# Review rubric

The generic questions the Review subagent asks of `spec.md`. A project rubric named by `review.override` in the Workflow file adds to these.

## The questions

1. **Traces to intent.** Does every Problem Statement, Solution Description and User Story trace to a line of `intent.md`? Flag content the intent does not ask for, and any intent line the spec drops.
2. **Must-haves filled.** Is every Must-have of the chosen Template, and every extra Must-have of its Template map entry, answered with content, not a placeholder or "TBD"?
3. **Testable acceptance criteria.** Can each acceptance criterion be answered with yes or no by a test or an observation? Flag "works well", "fast" and any criterion with no observable result.
4. **Fact tags.** Does every looked-up fact carry `checked: <path or source>` or `assumption`? Open each cited source to answer this. Flag an untagged fact, and a `checked:` whose source does not hold it.
5. **Owned open questions.** Does every open question name who answers it and by when, or say it is parked with the reason? Read every section for this, not only Open Questions: a choice the spec leaves for later is an open question wherever it stands. Flag each one no one owns.
6. **NFRs cover security and performance.** Do the NFRs state a position on security and on performance, even "no impact, because <reason>"?
7. **Decisions kept.** Does the spec carry out every decision in `decisions.md` and `explore.md` that shapes what is built or how it is checked? Flag a decision the spec drops or contradicts, and name it. A decision that any section of the spec states is kept, also when no criterion or check covers it. The latest decision on a topic counts. Skip records of the process, such as the route, the parent or an approval.
8. **Proofs that decide.** For each check the spec names for an acceptance criterion: does it fail when the promised outcome is missing, and pass for every result that meets the criterion? Flag a check that looks at a step on the way instead of the outcome, and one that demands more than the criterion promises. Judge what a check looks at, not how many cases it runs: which values, days, limits and sequences to test is the developer's test design, so a missing case is not a finding. Read each check together with its criterion: a short check that does not repeat what the criterion says is not a finding, and a criterion that only a named seam covers needs no check of its own.
9. **Critical assumptions checked first.** If a fact tagged `assumption` is wrong, does the solution or an acceptance criterion fail? Then the spec must say how that fact is checked before the build, or what happens instead. Flag a critical assumption with neither. An assumption that is cheap to correct later is not a finding.

## Steps

### 1. Review

Read `intent.md`, `explore.md`, `decisions.md`, `spec.md`, the Template, the Template map entry and each source that a `checked:` tag cites. Answer each question for the draft; add the project rubric's questions after these.

_Done when:_ every question has a verdict.

### 2. Report findings

List one finding per failed question: the question number, the quoted passage, what is wrong and a proposed fix. List nothing for a passed question, and add no suggestion beside the findings: a change no question fails is not reported. Say "all passed" when none failed. Do not edit `spec.md`.

_Done when:_ each finding quotes `spec.md` and carries a question number, or the report says "all passed".
