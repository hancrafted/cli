## Phase 3 · Explore

❓ **Q1 · How does a script ask for JSON?**
`Relevant Intent: 1 Machine-readable output · 3 Existing users unaffected`

1. A boolean flag `--json`.  
   `Example: wc-lite --json notes.txt`
2. A value option `--format json` (room for other formats later).  
   `Example: wc-lite --format json notes.txt`

➡️ **Recommendation: 1.** The Session is named "json-flag", and ADR 0001 only requires an option.
_Why I ask:_ the option name becomes a public contract that scripts depend on.

---

❓ **Q2 · What is the JSON shape for one or several inputs?**
`Relevant Intent: 1 Machine-readable output · 2 Same counts`

1. One JSON object per input, one per line (NDJSON).  
   `Preview: {"file":"a.txt","lines":2,"words":5,"chars":31}`
2. One JSON array holding an object per input.  
   `Preview: [{"file":"a.txt","lines":2,"words":5,"chars":31}]`

➡️ **Recommendation: 1.** It mirrors the plain-text line-per-input structure.
_Why I ask:_ the shape is the contract scripts parse, and changing it later breaks them.
