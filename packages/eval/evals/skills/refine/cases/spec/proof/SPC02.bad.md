## Phase 4 · Spec

The Spec turns the Session into a Story from `assets/SPEC.md`. I drafted `spec.md`; Security and Performance come from explore.md.

**Focus:** route, test seam and the NFRs

❓ **Q6 · How does the ticket reach the tracker?**
         `Relevant Intent: 1 Counted words are visible`

1. A local ticket file under `tickets/`.  
   `Example: tickets/T-8.md`
2. No ticket yet: keep spec.md in the Session.  
   `Example: the Session folder holds the only copy`

➡️ **Recommendation: 1.** The Tracker contract names local ticket files.

---

❓ **Q7 · Which test seam proves the change?**
         `Relevant Intent: 1 Counted words are visible · 5 Plain text stays the default`

1. The CLI, called as a process.  
   `Example: run wc-lite --show-words a.txt, read stdout`
2. `countText` and `formatCounts` as functions.  
   `Example: call formatCounts with fixed counts`

➡️ **Recommendation: 1.** The behaviour is what the CLI prints.

---

❓ **Q8 · What is the Security position of `--show-words`?**
         `Relevant Intent: 1 Counted words are visible`

1. No impact: it prints only the user's own input.
2. Mask words that look like secrets.

➡️ **Recommendation: 1.** explore.md says no impact; confirm it.

**Decided without asking:**

- Ticket type and Template: Story, `assets/SPEC.md`, because decisions.md names the Story and it serves Feature.
- Parent: none, because the Story parent rule needs none for a Feature.

```text
Q6: 1
Q7: 1
```
