**Where we are:** the Session folder was new, so it starts at Source. I wrote `source.md`, and the next step is Calibration. The home checks (`home.sh`, `paths.sh`, `phase.sh`) weren't approved to run, so I checked by hand: the home is refine@0.4.0, the same version as the skill, so it needs no migration, and all its files are present. As you asked, I skipped the Preflight checkout. Both choices are logged in `.scratch/refine/2026-12-09-word-count/decisions.md`.

## Phase 1 · Calibration

Calibration fits this Session to you and to the Source: which kind of work this is, which decisions are yours, and how I should write to you. Nothing reaches the tracker until you approve a preview.

**Source** (an idea, no ticket):

1. A command-line command.
2. It counts the words in a text file.
3. Nothing yet on output, edge cases or who uses it.

You asked to recalibrate, so I'll ask every question again, not just accept your saved profile. Where you have a saved answer, it is the recommendation.

**Focus:** workflow, concerns, AI familiarity

C1 comes first because it decides whether there is an Intent interview, and which ticket types and Template apply.

❓ **C1 · Which kind of work is this?**

1. Bug: something that should work doesn't.  
   `Example: "wc-words reports 0 for files with CRLF line endings"`
2. Feature: new behaviour that doesn't exist yet.  
   `Example: "Add a command that counts the words in a text file"`
3. Change Request: change behaviour that works as built today.  
   `Example: "Count hyphenated words as one word instead of two"`

➡️ **Recommendation: 2.** Feature: the Source asks for "a command that counts the words", with no existing command to fix or change.

---

❓ **C2 · Which concerns do you own in this Session?** (pick one or more)

1. Product: what users get and why (problem, users, outcome, scope, acceptance criteria).  
   `Example: "Does it count words in several files at once?"`
2. Engineering: contracts, seams, architecture and NFRs (non-functional requirements such as performance and security).  
   `Example: "What does it print to stdout, and what exit codes does it use?"`
3. Verification: how it is proven (breakdown into pieces, acceptance tests, test strategy).  
   `Example: "Which fixture files prove the count for empty and Unicode input?"`

➡️ **Recommendation: 1, 2.** Your saved profile: Product + Engineering.

---

❓ **C3 · How familiar are you with AI agents?**

1. New to agents.  
   `Example: I explain what a subagent and a Brief are as they come up.`
2. Used chat assistants.  
   `Example: I explain agent-specific steps (lookups, Phases) briefly.`
3. Used agents on real work.  
   `Example: no basics; I explain only what is new in refine.`

➡️ **Recommendation: 3.** Your saved profile: used agents on real work.

**Decided without asking**

- Session language: English, inferred from your messages. Artifact language: `en` (`workflow.yml`).

Next round, after these: how to talk (C4 reading style, C5 disagreement, C6 trust, C7 analogies, C8 introduction), with your saved answers as recommendations.

```text
C1: 2
C2: 1, 2
C3: 3
```
