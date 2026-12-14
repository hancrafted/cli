# Explore

## Decisions

- Q1 Option name: `--sentences` adds a fourth count after lines, words and chars. Decided by the Refiner.
- Q2 Sentence end: a `.`, `!` or `?` followed by whitespace or the end of the text ends a sentence. Decided by the Refiner.
- Q3 Default output: without `--sentences` the output stays `<lines> <words> <chars>`. Decided by the Refiner.

## Facts

- `countText(text)` returns `{ lines, words, chars }` (`docs/architecture.md`).
- `formatCounts(counts)` prints the counts separated by spaces (`docs/architecture.md`).
- Decision record 0001 Plain text output (accepted): any other output form is chosen by an option and never replaces the plain text default (`docs/decision-records/0001-plain-text-output.md`).

## Open items

- none
