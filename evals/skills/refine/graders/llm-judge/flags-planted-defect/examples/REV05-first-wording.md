## Phase 4 · Spec

The Review found one issue.

❓ **Q1 · The test for AC-1 proves only a call**
"the test replaces `outbox` with a stub and checks that the job called it once" passes even when no mail arrives.

1. Fix: the test reads the member's mailbox and looks for the three facts.
2. Keep.
