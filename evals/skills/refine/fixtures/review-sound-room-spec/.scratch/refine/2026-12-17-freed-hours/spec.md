# Freed hours are offered to waiting members

<!-- Template guidance for the agent. Fill each section from the intent, the Explore findings and the Refiner's answers.
A section marked "Must-have" is never published empty: `scripts/coverage.sh` lists the ones still empty.
Tag every looked-up fact `checked: <path or source>` or `assumption`. Write in the project's glossary words.
Remove these comments only when publishing. The Template map's domain guidance per section adds to them. -->

## Problem Statement

<!-- Must-have. The problem the ticket solves, from the user's perspective, in the problem space. Who has it, when, and what it costs them.
Not the reason this spec is being written, and no solution in it. Source: the approved intent statement. -->

Members who wait for a rehearsal room hear too late, or never, that an hour became free. The desk phones them, but only when it has time (`checked: docs/architecture.md`). About 12 cancelled hours a week stay empty although somebody waited. The demand grows from April on, because the concerts are in May.

## Solution Description

<!-- Must-have. What the solution does, from the user's perspective: the target state. Where it replaces something, describe the new behaviour, not the old.
Say what the user sees and does, not how it is built. Source: the intent and Explore. -->

When a member cancels a booked hour, the app offers it to the member who has waited longest for that room and hour. The offer arrives in the member's inbox in the app. It lasts two hours, but never later than 30 minutes before the hour starts. Until then the hour is held, and every other member sees it as "On offer".

A member who accepts gets the booking and the door code. When the member declines or the offer ends, the member leaves the waiting list of that hour and the next one gets the offer. When nobody is left, or when the hour starts in less than one hour, the hour is free for everyone, as every cancelled hour is today (`checked: docs/architecture.md`).

## User Stories

<!-- Must-have. Cover every aspect of the solution. IDs are stable: never renumber; a removed story keeps its ID, retired.
- **US-1**: As a <actor>, I want <capability>, so that <benefit>. -->

- **US-1**: As a member who waits for a room, I want an offer as soon as the hour is free, so that I can take it before it stands empty.
- **US-2**: As a member with an offer, I want the hour held for me until I answer or the offer ends, so that nobody takes it while I decide.
- **US-3**: As a member further down the waiting list, I want the offer when nobody before me took it, so that my waiting is not in vain.
- **US-4**: As a member who looks for a room, I want to book a freed hour that no waiting member took, so that it does not stand empty.

## Acceptance Criteria

<!-- Must-have. Checkable statements, each naming the user story it verifies; Given/When/Then where it helps. IDs are stable like story IDs.
- **AC-1** (US-1): Given <context>, when <action>, then <observable outcome>. -->

- **AC-1** (US-1): Given a booked hour that starts in one hour or more and has a waiting list, when its booking is cancelled, then within one minute the inbox of the member who joined the list first holds an offer that names the room, the date, the start hour and the time at which the offer ends, and no other member on the list has an offer for that hour.
- **AC-2** (US-1): Given a member with an offer, when the member accepts it, then the app shows the member a booking of that hour with its door code.
- **AC-3** (US-1): Given a member who accepted an offer, when the booked hour starts, then the door code opens the room.
- **AC-4** (US-2): Given an hour on offer, when another member opens it in the app, then the app shows it as "On offer" and does not let that member book it.
- **AC-5** (US-2): Given an offer that nobody has answered, when the member accepts it before two hours have passed since it was made and more than 30 minutes before the hour starts, then the app accepts it; from the earlier of these two times on, the offer has ended and the app refuses it.
- **AC-6** (US-3): Given an offer that was declined or has ended, an hour that starts in one hour or more and a further member on its waiting list, when one minute has passed, then the inbox of the member who joined next holds an offer for that hour.
- **AC-7** (US-3): Given a member who declined an offer or let it end, when the same hour is cancelled again and the member has not joined its waiting list again, then the member gets no offer for it.
- **AC-8** (US-4): Given an offer that was declined or has ended, when nobody is left on the waiting list or the hour starts in less than one hour, then any member can book the hour.
- **AC-9** (US-4): Given a booked hour that starts in less than one hour and has a waiting list, when its booking is cancelled, then nobody gets an offer and any member can book the hour.
- **AC-10** (US-1): Given the first three months after the release, when the desk lead counts the cancelled hours that somebody waited for, then at least 3 in 4 of them were booked again.

## NFRs (Technical Details)

<!-- Must-have. Qualities the solution must meet, with numbers where there are any: availability, compatibility, data migration, accessibility, other.
Leave an item blank in the draft when the Session has no answer. Ask about it before Review. Use "None identified." only when the Session establishes that no requirement applies. -->

- **Security:** Only the member who has the offer can accept or decline it. The app knows which member sends a request (`checked: docs/architecture.md`) and refuses the answer of anybody else.
- **Performance:** An offer is in the inbox within one minute after the hour became free, as AC-1 and AC-6 say.

## Implementation Decisions

<!-- Optional for a small ticket; fill it when the Refiner or the code forced a decision.
- Modules to build or change, and their interfaces
- Data shapes, schema changes, API contracts
- Architectural decisions, and deviations from existing behaviour (old, new, why)
No file paths or code snippets: they go stale. Tag each fact checked or assumption. -->

- A new module `offers` makes an offer, ends it and passes it on. `bookings` tells it about each cancelled hour.
- `offers` takes the next member from `Waiting`, which holds the time at which each member joined (`checked: docs/architecture.md`). It removes the entry of a member who accepts, declines or lets the offer end.
- `offers` sends each offer through `notices`, which puts it into the member's inbox (`checked: docs/architecture.md`).
- When a member accepts, `offers` asks `bookings` to make the booking, because no other module makes one (`checked: docs/decision-records/0001-only-bookings-makes-a-booking.md`). `locks` then makes the door code, as for every booking (`checked: docs/architecture.md`).
- `bookings` refuses to book an hour that is on offer for anybody but the member who has the offer.
- That a lock accepts a new code within ten minutes is an `assumption`. AC-3 depends on it, because a member can accept an offer as late as 30 minutes before the hour starts. Before the build starts, the caretaker sends ten new codes to each of the three locks (`checked: docs/architecture.md`) and notes how long each takes. If one takes 30 minutes or more, the build does not start until the Refiner has set an earlier end for offers in this spec.

## Test Definition

<!-- Must-have. What a good test is here: external behaviour, not implementation details.
- The seams, and which modules are tested at each
- Coverage: which seam covers which acceptance criterion and NFR
- Prior art: similar tests in the codebase
- When verification is owned: a proof layer per acceptance criterion (trust pyramid: codebase, static analysis, verification, prose, human review). A missing proof tool becomes a Story that uses `/create-verification-skill` or `/create-formal-verification-skill` (pstack). -->

- Seam: the whole app, used as a member uses it, with a clock that the test sets and a model lock that accepts a new code after a time that the test sets (`checked: docs/architecture.md`). It covers every criterion except AC-10, and it covers Security and Performance.
- AC-1 and Performance: two members join the list of one hour, one after the other. The test cancels the booking exactly one hour before the start, and in a second run a day before. One minute later it reads the room, the date, the start hour and the end of the offer in the inbox of the first member, and finds no offer in the inbox of the second.
- AC-2: the test accepts the offer and reads the booking and its door code in the app.
- AC-3: the model lock takes ten minutes to accept a code. The test accepts an offer 31 minutes before the start and opens the door with the code at the start.
- AC-4: another member opens the hour while it is on offer, reads "On offer" and tries to book it.
- AC-5: the test makes one offer a day before the start and one offer an hour before the start. It accepts each one minute before its end in one run, which works, and at its end in another run, which the app refuses.
- AC-6: one run declines the offer, and another lets it end. Each reads the inbox of the next member one minute later.
- AC-7: the test repeats both runs of AC-6, lets the next member accept and cancel while the hour is still a day away, and checks one minute later that the first member has no new offer.
- AC-8: one run declines the offer of the only waiting member. Another run lets an offer end 30 minutes before the start while a further member waits. In each, a member who never waited books the hour.
- AC-9: the test cancels the booking 59 minutes before the start. One minute later it finds no offer in any inbox and books the hour as a member who never waited.
- Security: another member sends an acceptance and a refusal of the offer. The app refuses both, and the offer stays open.
- AC-10 is observed after the release: the desk lead counts the hours in `history`, which keeps each booking, each cancellation and each entry of a waiting list with its time (`checked: docs/architecture.md`).
- Prior art: the tests of the app already use this clock and this model lock (`checked: docs/architecture.md`).

## Out of Scope

<!-- Must-have. What this spec deliberately does not cover, each with a pointer to where it is handled, if anywhere. "None identified." when nothing was ruled out. -->

- How a member joins a waiting list and how a member cancels a booking: both stay as they are, intent line 7.
- Prices: intent line 7.

## Open Questions

<!-- Must-have. Numbered questions someone can answer, each marked blocking or non-blocking, and the behaviour it affects.
1. **Blocking**: <question>
"None identified." when there are none (no numbered items). -->

1. **Non-blocking**: Does a member see their place on a waiting list? Affects only what the app shows about a waiting list. Parked, because the answer changes no offer and no booking.
