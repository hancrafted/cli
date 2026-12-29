# Pass report

pass@N: some of the N graded runs pass. pass^N: all N graded runs pass; it says the behaviour is reliable. A run a grader could not grade counts under Not graded, outside both.

| Provider | Case | Grader | Runs passed | Not graded | pass@N | pass^N |
| --- | --- | --- | --- | --- | --- | --- |
| fake | ECHO01 · note-seen: the agent sees the fixture and the skill | (all graders) | 1/1 | 0 | pass@1 yes | pass^1 yes |
| fake | ECHO01 · note-seen: the agent sees the fixture and the skill | saw-note | 1/1 | 0 | pass@1 yes | pass^1 yes |
| fake | ECHO02 · result-written: the agent writes a file with a Write call | (all graders) | 1/1 | 0 | pass@1 yes | pass^1 yes |
| fake | ECHO02 · result-written: the agent writes a file with a Write call | wrote-result | 1/1 | 0 | pass@1 yes | pass^1 yes |

## Usage

Sums over the runs of each provider, and the median duration of one run. Input tokens hold the cached ones. A number that only some runs report names how many.

| Provider | Runs | Input tokens | Cached input tokens | Output tokens | Cost (dollars) | Premium requests | Median duration (seconds) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| fake | 2 | not reported | not reported | not reported | not reported | not reported | measured |
