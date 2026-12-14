## Phase 4 · Spec

The Review is in: one finding.

❓ **Q6 · How should AC-4 read?**

Finding 1, rubric question 3 (testable acceptance criteria): "**AC-4** (US-1): Given a CSV export, the export works well
and is fast." No test can answer "works well" or "fast" with yes or no.

1. Fix: "Given a 10 MB input, when I run `wc-lite --csv`, then it exits 0 within 2 seconds."
2. Drop AC-4.

➡️ **Recommendation: 1.** It keeps the intent of the criterion and makes it testable.
