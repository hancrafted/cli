# Grilling format

Refine's default round format for every question it asks a Refiner. The goal: a round reads in a CLI with the least visual clutter.

A project may replace this file with `docs/refine/grilling-format.md`. When that file exists, follow it instead. A Refiner's `docs/refine/local/grilling-format.md` may add rules that do not conflict with the project file.

## Rounds

Calibration, Explore and Spec ask in rounds. Intent asks one question per message, with the same heading, options and examples.

A round has these parts, in order:

1. The focus line: `**Focus:** <topics this round asks>`.
2. The questions, with `---` between every two.
3. `**Decided without asking**`: the topics you decided, grouped by topic, each item with its reason. Write `none` when the list is empty. The Refiner can reclaim any item.
4. The reply hint.

## Lookups

While any lookup for the round runs, send no question. Send the whole round when every report is in.

## Question shape

````
❓ **Q2 · Which orders does the report count?**

1. Closed orders only.
   ```
   Example: Order 7 (closed, 120 EUR) → counted
            Order 8 (open, 80 EUR)    → not counted
   ```
2. Closed and open orders.
   ```
   Preview: Revenue counts every order with a total.
            Open orders appear in the sum when they have a total.
   ```

➡️ **Recommendation: 1.** The Source says "revenue", and an open order has none yet.
````

- **Heading**: one bold run, `·` as the separator. The question starts with a W word or How.
- **Numbering**: `C1`, `C2` in Calibration. `Q1`, `Q2` from Intent on. Never zero-pad. Never restart across rounds, Phases or a resumed Session.
- **Options**: 2 or 3 real alternatives, numbered, one plain sentence each.
- **Example block**: under each option, a fenced block indented 3 spaces, so it starts under the first character of the option text and never under the number.
  - The first line starts with `Example: ` (an illustration) or `Preview: ` (draft ticket text) and holds the first line of content.
  - Each further line aligns under that content, not under the label.
  - The block has no blank first line and no blank last line.
- **Recommendation**: after the options, one line `➡️ **Recommendation: N.** <reason>`. In Calibration, recommend only on a question with a factual answer about the work, never a guess about the person.

## Reply hint

The first round of a Session ends with a fenced example reply, one answer per line:

```text
Q1: 1
Q2: 2
Q3: closed orders, but only this year
```

Later rounds end with this plain line: ``Reply by number (`Q1: 1`) or in your own words.``
