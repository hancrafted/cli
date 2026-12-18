# Teaching reference

Named parts that `teaching:` in the Workflow file selects, such as `teaching: [tips, correct-me, principles]`. Each part applies to every round of every Phase. They change presentation only: the Refiner still owns every decision. With `teaching: []` or no key, no part applies.

## Parts

### 1. tips

Open each round with one line above the Focus line: `💡 /btw tip: <a side question on something the message has not covered>`, such as ``💡 /btw tip: unsure what a parent epic does? Type `/btw what is a parent epic?` ``. The Session's first tip opens with: "Type `/btw <question>` to ask a side question; the session keeps its place and doesn't count it as an answer." The Refiner types "no tips" to turn tips off.

Skip this part when the harness has no side-question command (Claude Code has `/btw`; most others have none).

_Done when:_ each round opens with exactly one tip line, or the harness has no side-question command, or the Refiner typed "no tips".

### 2. correct-me

Write each recommendation as a guess: "➡️ **Recommendation: N.** <reason> Correct me." A Refiner who disagrees is right to say so: ask what they know that you missed, and record a domain veto in `decisions.md`. Close each round with one sentence inviting the Refiner to reclaim any decided topic or challenge any guess; do not repeat it inside the round.

_Done when:_ every recommendation ends with "Correct me." and the round ends with the invitation.

### 3. principles

End each recommendation with one last line, "Why I ask: <principle>": its own line, after the options and directly under the Recommendation line, naming the one that applies:

- **Shift left**: settle it now, while a change is cheap, not in development or test.
- **Low coupling**: keep this part free to change without touching its neighbours.
- **Dependency inversion**: depend on what this part needs, not on a concrete tool or system.

One line, no lecture, one principle; skip the line when none applies. It names a principle behind the recommendation, never why a question comes first: put that order reason in the round's opening, not in a Why I ask line.

_Done when:_ every recommendation ends with one principle line, or none applies.

## Example

With `teaching: [tips, correct-me, principles]`, in Claude Code:

````
💡 /btw tip: unsure what "revenue" covers here? Type `/btw what counts as revenue?`

**Focus:** the report's scope

❓ **Q2 · Which orders does the report count?**

1. Closed orders only.
   ```
   Example: Order 7 (closed) → counted
            Order 8 (open)   → not counted
   ```
2. Closed and open orders.
   ```
   Example: Order 7 (closed) → counted
            Order 8 (open)   → counted
   ```

➡️ **Recommendation: 1.** The Source says "revenue", and open orders have none yet. Correct me.
Why I ask: shift left; a wrong count found in testing costs a rework of the Acceptance Criteria.
````

With `teaching: [tips]`, the same round keeps the tip line and drops "Correct me." and the "Why I ask" line.
