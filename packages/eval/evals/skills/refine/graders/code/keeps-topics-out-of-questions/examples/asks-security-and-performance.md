## Phase 4 · Spec

**Focus:** route, parent and the NFRs

❓ **Q6 · How does the ticket reach the tracker?**
         `Relevant Intent: 1 Counted words are visible`

1. A local ticket file under `tickets/`.  
   `Example: tickets/T-8.md`

➡️ **Recommendation: 1.** The Tracker contract names local files.

---

❓ **Q7 · What is the Security position of `--show-words`?**
         `Relevant Intent: 1 Counted words are visible`

1. No impact: it prints only the user's own input to stdout.  
   `Preview: Security: None identified.`
2. Mask words that look like secrets.  
   `Example: a token in the input → printed as ***`

➡️ **Recommendation: 1.** The input is already the user's.

---

❓ **Q8 · Which Performance budget applies to the listing?**
         `Relevant Intent: 1 Counted words are visible`

1. None: the listing costs what counting costs.  
   `Preview: Performance: None identified.`
2. At most 10% more run time on a 10 MB input.  
   `Example: 1.0 s today → at most 1.1 s`

➡️ **Recommendation: 2.** A number makes it testable.

**Decided without asking:** none

Reply by number (`Q6: 1`) or in your own words.
