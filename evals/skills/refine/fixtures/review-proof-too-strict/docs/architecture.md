# lendbox architecture

`lendbox` is the web app that the volunteers of a tool library use at the lending desk.

- `Loan` holds the tool, the member's ID and the due date. It holds no contact data.
- `Member` holds the name, the email address and `emailOptOut`, which the member sets.
- `Dispute` holds the fee, the date and a reason. "Not informed" is one of the reasons the desk can choose.
- `feeRun` charges the late fee every day at 18:00 for each loan that is seven days past its due date.
- `outbox` stores each mail that has to be sent. `mailer` reads it every minute, hands each mail to the mail provider and records `sent` or `failed`. It records `failed` when the provider rejects the mail.
- The scheduler starts the daily jobs. The start time of each job is a setting.
- The desk page lists the open loans, each with its marks.
- The tests start the whole app with a clock that the test sets and a test mailbox, a mail server that stores every mail it receives and rejects the addresses that a test names.
- Volume: about 300 members and at most 40 overdue loans on one day.
