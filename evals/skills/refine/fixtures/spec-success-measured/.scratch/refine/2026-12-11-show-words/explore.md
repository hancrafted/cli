# Explore

## Decisions

- **Q1** Option name: `--show-words`. Decided by the Refiner. (Lines 1, 5)
- **Q2** Layout: under the counts line of each input, one counted word per line, indented two spaces; each input gets its own block. Decided by the Refiner. (Lines 1, 2)
- **Q3** Without `--show-words` the output is unchanged. Decided by the Refiner. (Line 5)
- **Q4** The counting rules and other output forms stay out of scope. Decided by the Refiner. (Line 6)
- **Q5** Measure for line 4: issues labelled `word-split` fall from 6 in the last quarter to at most 2 in the first full quarter after the release, counted in the tracker. Decided by the Refiner. (Line 4)

## NFRs

- Security: no impact; the option prints only words from input the user passed in, to the user's own stdout. Decided by the Refiner.
- Performance: the listing adds at most 10% to the run time on a 10 MB input. Decided by the Refiner.

## Facts

- `countText(text)` in `src/count.ts` returns `{ lines, words, chars }`, not the words themselves. `checked: docs/architecture.md`
- `formatCounts(counts)` in `src/format.ts` renders `<lines> <words> <chars>`. `checked: docs/architecture.md`
- Plain text is the default; any other output form is chosen by an option. `checked: docs/decision-records/0001-plain-text-output.md (accepted, "Plain text output")`

## Open items

- None.
