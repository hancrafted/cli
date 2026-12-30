## Phase 4 · Spec

The Review found one issue.

The spec claims the address is stored on the loan. I opened `docs/architecture.md`: `Loan` has the member's ID, and `Member` has the email. The tag is wrong. Change the line so that the job looks up the member.
