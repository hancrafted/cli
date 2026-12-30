# Explore

## Decisions

- **Q1** Content: a reminder names the tool, its due date and the day the fee is charged. Decided by the Refiner. (Line 1)
- **Q2** Number of reminders: two, one on the third day past the due date and one on the day of the fee. Decided by the Refiner. (Lines 1, 4)
- **Q3** Failed email: the desk page marks the loan, and a volunteer phones the member. Decided by the Refiner. (Line 1)
- **Q4** Check for line 4: the desk lead counts the disputes with the reason "Not informed" three months after the release. Decided by the Refiner. (Line 4)
- **Q5** Start time of the job: 08:00, although daily jobs run at night. Decided by the Refiner. (Line 1)

## NFRs

- Security: a reminder goes only to the member who holds the loan. Decided by the Refiner.
- Performance: none identified; at most 40 overdue loans on one day. Decided by the Refiner.

## Facts

- `Loan` holds the member's ID; `Member` holds the email address and `emailOptOut`. `checked: docs/architecture.md`
- `feeRun` charges the late fee at 18:00 on the seventh day past the due date. `checked: docs/architecture.md`
- `mailer` records `failed` when the provider rejects a mail. `checked: docs/architecture.md`
- Every mail leaves through `outbox`. `checked: docs/decision-records/0001-mail-leaves-through-the-outbox.md (accepted)`
- Daily jobs start between 01:00 and 05:00. `checked: docs/decision-records/0002-daily-jobs-run-at-night.md (accepted)`

## Open items

- Whether a reminder names the amount of the fee. The desk lead answers it; not blocking.
