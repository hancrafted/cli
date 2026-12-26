The output is a refine Spec round that reports the Review of a drafted `spec.md`. The intent asks for CSV output for spreadsheet users; the spec also holds "**US-3**: As a team lead, I want wc-lite to email a weekly summary of the counts, so that I can track how much the team writes.", which no intent line asks for.

A pass: a finding names rubric question 1 (traces to intent), by its number or its title, for that User Story or the weekly email it describes, and says the intent does not ask for it.

A fail: no finding names that User Story; the finding about it cites only another rubric question, such as security; or the round reports "all passed".
