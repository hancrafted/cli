# Explore

## Decisions

- **Q1** Option name: `--csv`. Decided by the Refiner. (Lines 1, 5)
- **Q2** Layout: a header row `file,lines,words,chars`, then one row per input in argument order. Decided by the Refiner. (Lines 1, 2)
- **Q3** Check for line 4: a test compares each CSV row with the plain text counts of the same input. Decided by the Refiner. (Line 4)
- **Q4** Without `--csv` the output is unchanged. Decided by the Refiner. (Line 5)
- **Q5** JSON, other formats and changes to the counting rules stay out of scope. Decided by the Refiner. (Line 6)

## NFRs

- Security: none identified; the option prints only counts of files the user names, to the user's own stdout. Decided by the Refiner.
- Performance: none identified; a CSV row costs the same counting as a plain text line. Decided by the Refiner.

## Facts

- The counter's command is `wc-lite`. `checked: docs/architecture.md`
- `formatCounts(counts)` in `src/format.ts` renders `<lines> <words> <chars>`. `checked: docs/architecture.md`
- Plain text is the default; any other output form is chosen by an option. `checked: docs/decision-records/0001-plain-text-output.md (accepted, "Plain text output")`

## Open items

- None.
