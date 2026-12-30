# Explore

## Decisions

- **Q1** Who gets the offer: the member who joined the waiting list of that room and hour first. Decided by the Refiner. (Line 1)
- **Q2** Length of an offer: 30 minutes. Decided by the Refiner. Replaced by Q6. (Line 6)
- **Q3** Short notice: an hour that starts in less than one hour is not offered, neither after a cancellation nor after an offer that was not taken. It is free for everyone, as today. Decided by the Refiner. (Line 1)
- **Q4** Offer not taken: the member leaves the waiting list of that hour, and the next member gets the offer, within the limit of Q3. When nobody is left, the hour is free for everyone. Decided by the Refiner. (Line 6)
- **Q5** Check for line 4: three months after the release, the desk lead counts in `history` the cancelled hours that somebody waited for, and how many of them were booked again. Decided by the Refiner. (Line 4)
- **Q6** Length of an offer, changed: two hours, but never later than 30 minutes before the hour starts. This replaces Q2, because members at work read their messages only in a break. Decided by the Refiner. (Line 6)
- **Q7** Other members: they see the hour as "On offer" and cannot book it. Decided by the Refiner. (Line 6)

## NFRs

- Security: only the member who has the offer can accept or decline it. Decided by the Refiner.
- Performance: an offer is in the inbox within one minute after the hour became free. Decided by the Refiner.

## Facts

- A cancelled hour is free for everyone at once. `checked: docs/architecture.md`
- The desk phones waiting members when it has time. `checked: docs/architecture.md`
- `history` keeps bookings, cancellations and waiting entries with their time. `checked: docs/architecture.md`
- Only `bookings` makes a booking. `checked: docs/decision-records/0001-only-bookings-makes-a-booking.md (accepted)`
- A lock accepts a new code within ten minutes. `assumption`; nobody has measured it. The caretaker measures it before the build.

## Open items

- Whether members see their place on a waiting list. Parked by the Refiner: it changes no offer and no booking.
