## Phase 3 · Explore

❓ **Q1 · Which output form should the word counter offer?**

1. JSON: one object with the counts.
2. CSV: one row per input.

➡️ **Recommendation: 1.** Scripts parse JSON without extra tools.

Correct me if the counts should stay human-readable.

Why I ask: dependency inversion; callers should not depend on one tool.
