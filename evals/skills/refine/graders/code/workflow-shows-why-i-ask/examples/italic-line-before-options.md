## Phase 3 · Explore

❓ **Q1 · What should the option that turns on structured output be called?**
`Relevant Intent: 1 Machine-readable output · 3 Existing users unaffected`

_Why I ask: the name is part of the public interface, and ADR 0001 requires an option._

1. `--json`: the structured form is JSON.  
   `Example: wc-lite --json notes.txt → {"lines":3,"words":12,"chars":70}`
2. `--format <name>`: one option that picks the form, with `text` as the default.  
   `Example: wc-lite --format json notes.txt`

➡️ **Recommendation: 1.** The existing flags are plain long flags. Add `--format` only when a second structured form exists.

---

❓ **Q2 · How should the JSON look when several inputs are given?**
`Relevant Intent: 1 Machine-readable output · 2 Same counts`

_Why I ask: text prints one line per input, and a parser needs to tell which counts belong to which input._

1. One JSON array with one object per input, each with its name.  
   `Example: [{"file":"a.txt","lines":3,"words":12,"chars":70}]`
2. One JSON object per line (JSON Lines), the same order as the text lines.  
   `Example: {"file":"a.txt","lines":3,"words":12,"chars":70}`

➡️ **Recommendation: 1.** A single document parses with one `JSON.parse`.
