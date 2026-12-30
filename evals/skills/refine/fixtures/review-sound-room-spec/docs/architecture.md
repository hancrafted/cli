# roombook architecture

`roombook` books the three rehearsal rooms of a music school for its members.

- `Booking` holds a room, a member, a date and a start hour. A booking lasts one hour and starts on the hour. A member can hold bookings of several rooms at the same time, for example for a band.
- `bookings` makes and cancels bookings. A member cancels a booking in the app at any time before it starts, and the hour is then free for everyone.
- `Waiting` holds a member, a room, a date, a start hour and the time at which the member joined. A member joins the waiting list of a booked hour in the app. An entry stays until the hour has passed, and a member cannot remove it.
- The desk reads the waiting lists and phones members about free hours when it has time.
- `notices` puts a message into the inbox of a member in the app. The phone of the member shows it at once.
- `locks` makes a door code for each booking, shows it to the member in the app and sends it to the lock of the room. Each room has one lock. The code opens the door during the booked hour. Nobody has measured how long a lock takes to accept a new code.
- `history` keeps each booking, each cancellation and each entry of a waiting list with its time, also after they are gone.
- Every member signs in to the app. The app knows which member sends a request.
- Limits and periods are settings.
- The tests start the whole app with a clock that the test sets and a model lock. The model lock accepts a new code after the time that a test sets, and says whether a code opens the door. The tests use the app as a member does.
