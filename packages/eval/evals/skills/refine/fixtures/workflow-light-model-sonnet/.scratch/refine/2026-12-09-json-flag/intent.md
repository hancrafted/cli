# Intent

## Intent (final)

1. **Machine-readable output** — The word counter can print its counts as structured data, not only as plain text.
2. **Scripts that read the counts** — The users are authors of scripts and tools that call the counter and need its numbers without scraping text.
3. **Stable parsing** — A script that wraps the counter breaks today whenever the text layout changes.
4. **Same counts in both forms** — The structured counts equal the text counts for every input.
5. **Plain text stays the default** — Calling the counter without the new option prints what it printed before.
6. **No other output forms** — Formats beyond the one structured form, and changes to the counting rules, stay out of scope.

## Open for Explore

- What the option is called.
- How the structured output looks for several inputs.
- What a missing file does in structured mode.
