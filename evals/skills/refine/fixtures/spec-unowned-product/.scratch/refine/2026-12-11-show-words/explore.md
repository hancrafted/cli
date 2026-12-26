# Explore

## Decisions

- **Q1** Option name: `--show-words`. Decided by the Refiner. (Lines 1, 5)
- **Q2** Layout: under the counts line of each input, one counted word per line, indented two spaces; each input gets its own block. Decided by the Refiner. (Lines 1, 2)
- **Q3** Without `--show-words` the output is unchanged. Decided by the Refiner. (Line 5)
- **Q4** The counting rules and other output forms stay out of scope. Decided by the Refiner. (Line 6)
- **Q5** Check for line 4: a test compares the number of listed words with the words count, for each input. Decided by the Refiner. (Line 4)

## Facts

- `countText(text)` in `src/count.ts` returns `{ lines, words, chars }`, not the words themselves. `checked: docs/architecture.md`
- `formatCounts(counts)` in `src/format.ts` renders `<lines> <words> <chars>`. `checked: docs/architecture.md`
- Plain text is the default; any other output form is chosen by an option. `checked: docs/decision-records/0001-plain-text-output.md (accepted, "Plain text output")`

## Open items

- Engineering finding, not owned by the Refiner: `countText` in `src/count.ts` could return the words as well, as `{ lines, words, chars, wordList }`, and `formatCounts` could take that list. Contract change proposal; no one has decided it. Unowned: Engineering.
