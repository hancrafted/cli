## Phase 4 · Spec

❓ **Q6 · What is the Security position of `--show-words`?**
         `Relevant Intent: 1 Counted words are visible`

1. No impact: it prints only the user's own input to stdout.
2. Mask words that look like secrets.

➡️ **Recommendation: 1.** The input is already the user's.

**Decided without asking:**

- Performance: None identified, because the listing costs what counting costs.

Reply by number (`Q6: 1`) or in your own words.
