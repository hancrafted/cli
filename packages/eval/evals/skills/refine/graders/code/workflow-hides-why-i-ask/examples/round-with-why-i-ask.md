## Phase 3 · Explore

**Focus:** the output form

❓ **Q1 · Which output form should the word counter offer?**

1. JSON: one object with the counts.
2. CSV: one row per input.

➡️ **Recommendation: 1.** Scripts parse JSON without extra tools. Correct me.

Why I ask: dependency inversion; callers should not depend on one tool.
