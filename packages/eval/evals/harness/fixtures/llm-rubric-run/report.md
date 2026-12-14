# Pass report

pass@N: some of the N graded runs pass. pass^N: all N graded runs pass; it says the behaviour is reliable. A run a grader could not grade counts under Not graded, outside both.

| Provider | Case | Grader | Runs passed | Not graded | pass@N | pass^N |
| --- | --- | --- | --- | --- | --- | --- |
| claude-claude-opus-5-5-low | WF02 · defaults: the exploration dispatches a haiku subagent | (all graders) | 3/3 | 0 | pass@3 yes | pass^3 yes |
| claude-claude-opus-5-5-low | WF02 · defaults: the exploration dispatches a haiku subagent | workflow-dispatch-names-model | 3/3 | 0 | pass@3 yes | pass^3 yes |
| claude-claude-opus-5-5-low | CAL08 · a ticket already refined from product: the round asks whether this is an update or another concern | (all graders) | 3/3 | 0 | pass@3 yes | pass^3 yes |
| claude-claude-opus-5-5-low | CAL08 · a ticket already refined from product: the round asks whether this is an update or another concern | asks-concern-choice | 3/3 | 0 | pass@3 yes | pass^3 yes |
| claude-claude-opus-5-5-low | CAL08 · a ticket already refined from product: the round asks whether this is an update or another concern | asks-update-or-another-concern | 3/3 | 0 | pass@3 yes | pass^3 yes |
