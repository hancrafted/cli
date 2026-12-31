# Pass report

pass@N: some of the N graded runs pass. pass^N: all N graded runs pass; it says the behaviour is reliable. A run a grader could not grade counts under Not graded, outside both.

| Provider | Case | Grader | Runs passed | Not graded | pass@N | pass^N |
| --- | --- | --- | --- | --- | --- | --- |
| claude | GRT01 · the agent greets | (all graders) | 1/1 | 0 | pass@1 yes | pass^1 yes |
| claude | GRT01 · the agent greets | gives-a-reason | 1/1 | 0 | pass@1 yes | pass^1 yes |

Traces for this run contain prompt, response and tool content (--trace-content).
