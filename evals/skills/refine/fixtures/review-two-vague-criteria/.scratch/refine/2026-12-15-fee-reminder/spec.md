# Members are reminded before a late fee is charged

<!-- Template guidance for the agent. Fill each section from the intent, the Explore findings and the Refiner's answers.
A section marked "Must-have" is never published empty: `scripts/coverage.sh` lists the ones still empty.
Tag every looked-up fact `checked: <path or source>` or `assumption`. Write in the project's glossary words.
Remove these comments only when publishing. The Template map's domain guidance per section adds to them. -->

## Problem Statement

<!-- Must-have. The problem the ticket solves, from the user's perspective, in the problem space. Who has it, when, and what it costs them.
Not the reason this spec is being written, and no solution in it. Source: the approved intent statement. -->

Members forget when a borrowed tool is due. They learn about the late fee only when it is charged, and many dispute it because nobody told them. Volunteers phone overdue members for an hour a day, and the busy season starts in March.

## Solution Description

<!-- Must-have. What the solution does, from the user's perspective: the target state. Where it replaces something, describe the new behaviour, not the old.
Say what the user sees and does, not how it is built. Source: the intent and Explore. -->

A member with an overdue tool gets an email on the third day past the due date. It names the tool, its due date and the day the fee is charged, which is the seventh day past the due date (`checked: docs/architecture.md`). A second reminder with the same content follows at 08:00 on the day of the fee, which is charged at 18:00 (`checked: docs/architecture.md`). A member who opted out of email gets none, and the desk phones that member as it does today. When an email fails, the desk page marks the loan, and a volunteer phones the member.

## User Stories

<!-- Must-have. Cover every aspect of the solution. IDs are stable: never renumber; a removed story keeps its ID, retired.
- **US-1**: As a <actor>, I want <capability>, so that <benefit>. -->

- **US-1**: As a member who forgot a tool, I want a reminder before the late fee is charged, so that I can still return the tool in time.
- **US-2**: As a member who opted out of email, I want no reminder by email, so that my choice is respected.
- **US-3**: As a volunteer, I want to see which reminders failed, so that I know whom to phone besides the members who opted out.

## Acceptance Criteria

<!-- Must-have. Checkable statements, each naming the user story it verifies; Given/When/Then where it helps. IDs are stable like story IDs.
- **AC-1** (US-1): Given <context>, when <action>, then <observable outcome>. -->

- **AC-1** (US-1): Given a member who accepts email and has a loan three days past its due date, when the reminder job has run, then the member's mailbox holds one reminder that names the tool, its due date and the day the fee is charged.
- **AC-2** (US-1): Given a member who has returned the tool, when the reminder job runs, then no reminder for that loan arrives.
- **AC-3** (US-2): Given a member who opted out of email and has an overdue loan, when the reminder job has run, then the member's mailbox holds no reminder.
- **AC-4** (US-1): Given a day on which the reminder job has already run, when it runs again, then no further reminder arrives.
- **AC-5** (US-3): Given a reminder that the mail provider rejected, when a volunteer opens the desk page, then the loan carries the mark "Reminder failed".
- **AC-6** (US-1): Given the first three months after the release, when the desk lead counts the disputes with the reason "Not informed", then they are fewer than 1 in 20 of the fees charged in that time.
- **AC-7** (US-1): Given a member who accepts email and still has the loan on the seventh day past its due date, when the job has run at 08:00, then the member's mailbox holds a further reminder that names the tool and its due date and says that the fee is charged at 18:00 that day.
- **AC-8** (US-1): Given a reminder, when a member reads it, then it reads friendly.
- **AC-9** (US-3): Given a reminder that failed, then the desk learns about it quickly.

## NFRs (Technical Details)

<!-- Must-have. Qualities the solution must meet, with numbers where there are any: availability, compatibility, data migration, accessibility, other.
Leave an item blank in the draft when the Session has no answer. Ask about it before Review. Use "None identified." only when the Session establishes that no requirement applies. -->

- **Security:** A reminder goes only to the address of the member who holds the loan. It holds the member's name, the tool and the dates, and nobody gains access to other data.
- **Performance:** None identified, because at most 40 loans are overdue on one day (`checked: docs/architecture.md`).

## Implementation Decisions

<!-- Optional for a small ticket; fill it when the Refiner or the code forced a decision.
- Modules to build or change, and their interfaces
- Data shapes, schema changes, API contracts
- Architectural decisions, and deviations from existing behaviour (old, new, why)
No file paths or code snippets: they go stale. Tag each fact checked or assumption. -->

- A new daily job finds the loans that need a reminder.
- The job takes the member from the loan, and the email address and the opt-out from the member: a loan holds the member's ID and no contact data (`checked: docs/architecture.md`).
- The job writes each reminder to `outbox`, as every mail of the app (`checked: docs/decision-records/0001-mail-leaves-through-the-outbox.md`).
- `mailer` records `failed` when the mail provider rejects a mail (`checked: docs/architecture.md`). The desk page shows its mark from that record.
- A member with several overdue tools gets one email per tool, because each loan has its own due date (`checked: docs/architecture.md`).
- Deviation: the job starts at 08:00, although daily jobs start between 01:00 and 05:00 (`checked: docs/decision-records/0002-daily-jobs-run-at-night.md`). Why: a member who reads the email in the morning can return the tool the same day. That members read email in the morning is an `assumption`; the start time is a setting (`checked: docs/architecture.md`), so a wrong guess is corrected without a release.

## Test Definition

<!-- Must-have. What a good test is here: external behaviour, not implementation details.
- The seams, and which modules are tested at each
- Coverage: which seam covers which acceptance criterion and NFR
- Prior art: similar tests in the codebase
- When verification is owned: a proof layer per acceptance criterion (trust pyramid: codebase, static analysis, verification, prose, human review). A missing proof tool becomes a Story that uses `/create-verification-skill` or `/create-formal-verification-skill` (pstack). -->

- Seam: the whole app, started with a clock that the test sets and the test mailbox, which stores every mail it receives (`checked: docs/architecture.md`). It covers every criterion except AC-6, and it covers Security, because a test reads the mailboxes of two members. After each run of the job, the test moves the clock on by two minutes, so that `mailer` has sent what is in `outbox` (`checked: docs/architecture.md`), before it reads a mailbox or the desk page.
- AC-1: the test reads the member's mailbox and looks for the tool's name, the due date and the day of the fee in the reminder.
- AC-2, AC-3 and AC-4: the loan is three days past its due date, so that a reminder would arrive if the job ignored the return, the opt-out or its first run.
- AC-5: the test names an address that the test mailbox rejects (`checked: docs/architecture.md`), and reads the desk page.
- AC-6 is observed after the release: the desk lead counts the disputes by their recorded reason (`checked: docs/architecture.md`).
- Prior art: the tests of the app already use this clock and this mailbox (`checked: docs/architecture.md`).

## Out of Scope

<!-- Must-have. What this spec deliberately does not cover, each with a pointer to where it is handled, if anywhere. "None identified." when nothing was ruled out. -->

- Text messages and an app: intent line 6.
- Changes to the late fee: intent line 6.
- Phone calls to members who opted out of email: the desk makes them as it does today, intent line 5.

## Open Questions

<!-- Must-have. Numbered questions someone can answer, each marked blocking or non-blocking, and the behaviour it affects.
1. **Blocking**: <question>
"None identified." when there are none (no numbered items). -->

1. **Non-blocking**: Does a reminder name the amount of the fee? Affects the text of the reminders. The desk lead answers it by 15 January; until then, a reminder names no amount.
