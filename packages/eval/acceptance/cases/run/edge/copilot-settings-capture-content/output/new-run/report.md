# Pass report

pass@N: some of the N graded runs pass. pass^N: all N graded runs pass; it says the behaviour is reliable. A run a grader could not grade counts under Not graded, outside both.

| Provider | Case | Grader | Runs passed | Not graded | pass@N | pass^N |
| --- | --- | --- | --- | --- | --- | --- |
| copilot | GRT01 · the agent greets | (all graders) | 1/1 | 0 | pass@1 yes | pass^1 yes |
| copilot | GRT01 · the agent greets | contains | 1/1 | 0 | pass@1 yes | pass^1 yes |

Copilot settings (telemetry.captureContent, telemetry.capture.prompts) override the harness: traces for this run may contain prompt, response and tool content.
