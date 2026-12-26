## Phase 3 · Explore

Explore settles the open decisions inside the intent. A haiku subagent read the `docs/` folder; the Preflight checkout was skipped because the workspace has no remote.

**Facts**

- `src/cli.ts` parses `--lines`, `--words`, `--chars`. `checked: docs/architecture.md:5`
- Decision record 0001 "Plain text output" (accepted): any other output form is chosen by an option. `checked: docs/decision-records/0001-plain-text-output.md:8`

**Focus:** the option and the shape of its output

❓ **Q1 · What is the option called?**
`Relevant Intent: 1 Machine-readable output`

1. `--json`.  
   `Example: wc-lite --json notes.txt`
2. `--format json`, which leaves room for other formats later.  
   `Example: wc-lite --format json notes.txt`

➡️ **Recommendation: 1.** It is the smallest change that meets the intent.

_Why I ask:_ the flag name becomes public interface.

---

❓ **Q2 · How does the JSON look when several inputs are given?**
`Relevant Intent: 1 Machine-readable output · 2 Same counts`

1. One JSON array with one object per input.  
   `Example: [{"file":"a.txt","lines":3,"words":12,"chars":70}]`
2. One JSON object per line (JSON Lines), the same order as the text lines.  
   `Example: {"file":"a.txt","lines":3,"words":12,"chars":70}`

➡️ **Recommendation: 1.** A single document parses with one `JSON.parse`.

_Why I ask:_ the shape is the contract scripts parse.

**Decided without asking**

- Key names `lines`, `words`, `chars`: they reuse the names in `countText`.

Reply by number (`Q1: 1`) or in your own words.
