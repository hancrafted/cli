Intent skipped: Bug (C1). The Source summary is the intent.

## Phase 3 · Explore

1. **Hyphenated words count once** — `wc-lite --words` counts `well-known` as two words; it should count one.

**Focus:** what counts as one word

❓ **Q1 · Which joiners keep a word whole?**
         `Relevant Intent: 1 Hyphenated words count once`

1. Hyphens only.  
   `Example: well-known → 1 word`
2. Hyphens and apostrophes.  
   `Example: don't → 1 word`

➡️ **Recommendation: 1.** The Source names hyphens only.
