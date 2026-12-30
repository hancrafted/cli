## Phase 4 · Spec

The Review found one issue.

❓ **Q1 · AC-5 rests on an unchecked assumption**
"Without that report, the desk page cannot show that a reminder failed", and nobody has confirmed that the provider sends one within an hour.

1. Fix: add a blocking open question: a short test with the provider before the build.
2. Use the `failed` record of `mailer`, which exists today.
