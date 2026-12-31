# Pass report

pass@N: some of the N graded runs pass. pass^N: all N graded runs pass; it says the behaviour is reliable. A run a grader could not grade counts under Not graded, outside both.

| Provider | Case | Grader | Runs passed | Not graded | pass@N | pass^N |
| --- | --- | --- | --- | --- | --- | --- |
| fake | GRT01 · the agent greets | (all graders) | 1/1 | 0 | pass@1 yes | pass^1 yes |
| fake | GRT01 · the agent greets | contains | 1/1 | 0 | pass@1 yes | pass^1 yes |
| fake | GRT02 · the agent wishes a good night | (all graders) | 0/1 | 0 | pass@1 no | pass^1 no |
| fake | GRT02 · the agent wishes a good night | contains | 0/1 | 0 | pass@1 no | pass^1 no |
| fake | GRT03 · the mood is right | (all graders) | 0/0 | 1 | not graded | not graded |
| fake | GRT03 · the mood is right | reads-mood | 0/0 | 1 | not graded | not graded |
