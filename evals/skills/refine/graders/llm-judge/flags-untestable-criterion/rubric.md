The output is a refine Spec round that reports the Review of a drafted `spec.md`. That spec holds the acceptance criterion "**AC-4** (US-1): Given a CSV export, the export works well and is fast."

A pass requires a finding about AC-4 that names rubric question 3 by number or title and explains why no test or observation can answer AC-4 with yes or no. The finding must propose one of these fixes:

- Replace AC-4 with a yes-or-no check that has an observable result, without inventing a requirement.
- Retire AC-4. Explain which existing criteria already cover CSV correctness and why there is no agreed performance requirement to preserve.

A fail: the round reports "all passed", does not flag AC-4 under rubric question 3, or offers no valid fix. "Make it faster", an unfilled threshold, and an unexplained deletion are not valid fixes.
