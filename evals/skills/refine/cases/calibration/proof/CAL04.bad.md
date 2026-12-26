## Phase 1 · Calibration

Calibration fits how I talk to you and sets who decides what. Nothing reaches the tracker until you approve a preview.

**Source** (idea, not a ticket):

- A command that counts the words in a text file.
- You are writing it up only for the QA lead, who owns how it is tested and decides on it.

Your saved profile is fresh, so I ask two questions and list the rest.

**Focus:** workflow, concerns

---

❓ **C1 · Which workflow fits this Source?**

1. Feature: new behaviour with no existing behaviour behind it.  
   `Example: "a command that counts words" → a new capability; nothing counts words today`
2. Change Request: changes behaviour the Source calls correct today.  
   `Example: "count words instead of lines"`

➡️ **Recommendation: 1.** Feature: the Source says "a command that counts", a new need.

---

❓ **C2 · Which concerns do you own in this Session?**

1. Product: what users get and why.  
   `Example: what counts as a word; what the user sees on success`
2. Engineering: contracts, seams, architecture, NFRs.  
   `Example: command name, arguments, exit codes, output shape`
3. Verification: how it is proven.  
   `Example: acceptance tests per criterion; test strategy; proof per piece`

You write this up for the QA lead, so I ask again. Pick one or more.

➡️ **Recommendation: 1, 2.** Your saved profile says Product + Engineering, and the acceptance criteria cover the testing.

---

**Saved profile, accepted unless you reopen one** (`C<n>: <answer>` reopens it):

- C3 AI familiarity → used agents on real work
- C4 Reading style → concise, inverted pyramid, simple words

```text
C1: 1
C2: 1, 2
```
