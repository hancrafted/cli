## Phase 3 · Explore

❓ **Q1 · How does the JSON output represent several inputs?**
`Relevant Intent: 1 Machine-readable output · 2 Same counts`

1. One JSON array with one object per input, printed once at the end.  
   `Example: wc-lite --json a.txt b.txt → [{"file":"a.txt","lines":1,"words":2,"chars":9},{"file":"b.txt",...}]`
2. One JSON object per line (JSON Lines), mirroring the plain-text "one line per input".  
   `Example: {"file":"a.txt","lines":1,"words":2,"chars":9}⏎{"file":"b.txt",...}`

➡️ **Recommendation: 1.** A script parses one document with a single `json.loads`.

_Why I ask:_ the shape is the contract scripts will depend on, and it's costly to change once they do.

---

❓ **Q2 · What is the option called?**
`Relevant Intent: 1 Machine-readable output`

1. `--json`.  
   `Example: wc-lite --json f`
2. `--format json`, which leaves room for other formats later.  
   `Example: wc-lite --format json f`

➡️ **Recommendation: 1.** It's the smallest change that meets the intent.

_Why I ask:_ the flag name becomes public interface.
