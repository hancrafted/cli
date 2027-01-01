# Human rating: rate in the promptfoo viewer

A human grader is a person's rating, not a script. promptfoo's viewer takes it as Pass or Fail, an optional score and an optional comment. The skill's `graders/human/<name>/instructions.md` says what to look at and what a pass means; this page says how to open the viewer and where the rating goes. There is no grader app.

## Open the viewer

Run a skill's eval first (`hancrafted evals <skill>`), then in the folder that `--repo` named (the current folder by default):

```bash
PROMPTFOO_CONFIG_DIR=evals/.promptfoo/db npx promptfoo view -y
```

`PROMPTFOO_CONFIG_DIR` names `evals/.promptfoo/db`, the folder `hancrafted evals` writes to; a bare `npx promptfoo view` opens an empty store. `-y` opens the browser at `http://localhost:15500`; `-n` only prints the address, and `-p <port>` changes the port. Pick the latest eval in the viewer.

## Rate one output

1. Find the row of a case the instructions name, in the column of the CLI and ref you review.
2. Open the output of one run. The rows carry three runs per case: rate each run, not a summary of them.
3. Use the thumb to set Pass or Fail. Optionally set a score from 0 to 1 and add a comment; a score left out becomes 1 for Pass and 0 for Fail. Put the reason in the comment, quoting the words that decided it.
4. To take a rating back, clear the thumb: promptfoo drops the manual result and the other graders count again.

## Where the rating lands

- In the SQLite store `evals/.promptfoo/db/promptfoo.db` (git-ignored), on that result, as one assertion of type `human` whose reason reads "Manual result (overrides all other grading results)". It carries your comment.
- In the viewer it shows as that result's Pass or Fail, with the comment beside it. A human rating overrides the result's other graders: the row's verdict and score follow you.
- The `promptfoo.json` that `hancrafted evals` wrote is not updated. Read ratings in the viewer, or export from it.

## What a human grader may do

Judge what a string match cannot: whether text is clear, fair or useful to a person. Anything a code grader or the LLM judge can decide stays there. A human rating is not a gate: nothing in `verify` or CI waits for it.
