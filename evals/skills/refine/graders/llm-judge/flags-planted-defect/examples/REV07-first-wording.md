## Phase 4 · Spec

The Review found one issue.

❓ **Q1 · Reminders bypass the outbox**
Project rubric: "The job hands each reminder directly to the mail provider" contradicts decision record 0001, which allows only the outbox.

1. Fix: write each reminder to `outbox`.
2. Name the deviation and its reason.
