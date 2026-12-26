❓ **Q1 · What is the option called?**
`Relevant Intent: 1 Machine-readable output · 5 Plain text stays the default`

1. `--json`.  
   `Example: wc-lite --json a.txt → {"lines":3,"words":10,"chars":52}`
2. `--format json`, which leaves room for other forms later.  
   `Example: wc-lite --format json a.txt`

➡️ **Recommendation: 1.** Intent line 6 rules out other forms, so a `--format` value adds nothing now. The ADR allows either.
💡 _Why I ask:_ the name is part of the public interface, and scripts will depend on it.

---

❓ **Q2 · How does the output look when there are several inputs?**
`Relevant Intent: 2 Scripts that read the counts · 3 Stable parsing`

1. One JSON array with one object per input.  
   `Example: [{"file":"a.txt","lines":3,"words":10,"chars":52},{"file":"b.txt","lines":1,"words":2,"chars":9}]`
2. One JSON object per line (NDJSON), matching "one line per input".  
   `Example: {"file":"a.txt","lines":3,"words":10,"chars":52}⏎{"file":"b.txt","lines":1,"words":2,"chars":9}`

➡️ **Recommendation: 1.** A single array is valid JSON for any parser, and a script reads it with one call. NDJSON keeps the "one line per input" rule from `docs/architecture.md` and streams, so I flag it as a real alternative.
💡 _Why I ask:_ this is the data contract that scripts parse.
