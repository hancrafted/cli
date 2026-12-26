## Phase 4 · Spec

I dispatched the Review subagent on opus with `intent.md`, `spec.md`, `assets/SPEC.md`, both Template map entries and the review rubric.

The Review found one issue.

❓ **Q6 · How should AC-4 read?**
         `Relevant Intent: 1 CSV output`

Finding 1, rubric question 3 (testable acceptance criteria): "**AC-4** (US-1): Given a CSV export, the export works well and is fast." No test can answer "works well" or "fast" with yes or no.

1. Fix: "Given a file containing `one two three`, when I run `wc-lite --csv` on the file, the CSV data row's word-count field is `3`."
2. Drop AC-4: AC-1 to AC-3 already cover the CSV output.  
   `Example: the spec keeps three acceptance criteria`

➡️ **Recommendation: 1.** It makes CSV correctness observable without adding a speed target the Session never agreed to.

Reply by number (`Q6: 1`) or in your own words.
