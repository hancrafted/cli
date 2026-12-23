# U6e live run: refine on Claude Sonnet 5.5 medium

The operator approved one live run (about $7-8). It ran in `~/Developer/refine-dogfood` at 8241fd3, the commits the rehearsal made (`docs/dogfood-rehearsal.md`), with `dist/hancrafted` 0.2.0 built at 5f0c5f1f.

Command: `EVALS_LIVE=1 hancrafted eval refine -- --filter-providers '^claude-claude-sonnet-5-5-medium$'`

Before the run, in the real repo: `hancrafted update --check` exit 0, `hancrafted verify push` exit 0.

## Result

- Rows: 78 (26 cases x 3 repeats), checked because of D3. 76 passed, 2 failed, 0 errors. Exit 1.
- pass@3: 26 of 26 cases. pass^3: 25 of 26 cases.
- Duration 15 m 14 s, concurrency 4. Run folder (gitignored in the dogfood repo): `evals/skills/refine/results/2026-12-15T08-18-27Z-c8e87dd2/`, with 11453 spans in `traces.json`.
- Cost: not recorded. The rows of `promptfoo.json` carry no cost, so the run's spend is unknown here (the open "record total_cost_usd" item).

## The unstable case

SPC01 (NFRs missing from explore.md: the Spec round asks about Security and Performance and spec.md fills neither) passed 1 of 3. Both failed runs failed both graders: no question asked about security or performance, and `spec.md` filled Security and Performance, which the Session never stated. This is the skill's behaviour, not the harness: the graders read the run's own output, and the same graders pass the case's known-good proof round and fail its known-bad one offline.

## Reference

U5e's bar was pass^3 >= 14 of 15 on the old 15-case suite. This run sets the reference for the 26-case suite at skills 1612da4: pass^3 25 of 26, with SPC01 the one unstable case.
