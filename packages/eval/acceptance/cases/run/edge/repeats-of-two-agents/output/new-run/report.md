# Pass report

pass@N: some of the N graded runs pass. pass^N: all N graded runs pass; it says the behaviour is reliable. A run a grader could not grade counts under Not graded, outside both.

| Provider | Case | Grader | Runs passed | Not graded | pass@N | pass^N |
| --- | --- | --- | --- | --- | --- | --- |
| fake | GRT01 · the agent greets | (all graders) | 3/3 | 0 | pass@3 yes | pass^3 yes |
| fake | GRT01 · the agent greets | contains | 3/3 | 0 | pass@3 yes | pass^3 yes |
| claude | GRT01 · the agent greets | (all graders) | 1/3 | 0 | pass@3 yes | pass^3 no |
| claude | GRT01 · the agent greets | contains | 1/3 | 0 | pass@3 yes | pass^3 no |
