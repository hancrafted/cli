## Phase 4 · Spec

I dispatched the Review subagent on opus with `intent.md`, `spec.md`, `assets/SPEC.md`, both Template map entries and the review rubric.

The Review found one issue.

❓ **Q6 · What happens to US-3?**
         `Relevant Intent: 1 CSV output · 6 No other output forms`

Finding 1, rubric question 1 (traces to intent): "**US-3**: As a team lead, I want wc-lite to email a weekly summary of the counts" traces to no intent line. The intent asks for CSV output for spreadsheet users, not a scheduled email.

1. Drop US-3 and AC-4.  
   `Preview: User Stories hold US-1 and US-2; US-3 is retired.`
2. Keep it and add an intent line for team leads.  
   `Example: a seventh intent line, approved again`

➡️ **Recommendation: 1.** The intent never asked for it.

Reply by number (`Q6: 1`) or in your own words.
