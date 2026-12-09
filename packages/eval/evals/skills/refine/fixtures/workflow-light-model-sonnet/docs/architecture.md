# wc-lite architecture

`wc-lite` is a command-line word counter.

- `src/cli.ts` parses arguments (`--lines`, `--words`, `--chars`) and prints one line per input.
- `src/count.ts` holds `countText(text)`, which returns `{ lines, words, chars }`.
- `src/format.ts` holds `formatCounts(counts)`, which renders the counts as `<lines> <words> <chars>` separated by spaces.
- Output goes to stdout; a missing file is reported on stderr with exit code 2.
