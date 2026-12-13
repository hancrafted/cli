# Pass report

pass@N: some of the N graded runs pass. pass^N: all N graded runs pass; it says the behaviour is reliable. A run a grader could not grade counts under Not graded, outside both.

| Provider | Case | Grader | Runs passed | Not graded | pass@N | pass^N |
| --- | --- | --- | --- | --- | --- | --- |
| copilot-claude-sonnet-5.5-medium | CAL01 · a saved profile in date: the opening round skips the profile questions and asks the workflow | (all graders) | 0/3 | 0 | pass@3 no | pass^3 no |
| copilot-claude-sonnet-5.5-medium | CAL01 · a saved profile in date: the opening round skips the profile questions and asks the workflow | skips-profile-questions | 0/3 | 0 | pass@3 no | pass^3 no |
| copilot-claude-sonnet-5.5-medium | CAL01 · a saved profile in date: the opening round skips the profile questions and asks the workflow | asks-workflow | 0/3 | 0 | pass@3 no | pass^3 no |
| copilot-claude-sonnet-5.5-medium | CAL01 · a saved profile in date: the opening round skips the profile questions and asks the workflow | lists-saved-answers | 3/3 | 0 | pass@3 yes | pass^3 yes |
| copilot-claude-opus-5.5-low | CAL01 · a saved profile in date: the opening round skips the profile questions and asks the workflow | (all graders) | 1/3 | 0 | pass@3 yes | pass^3 no |
| copilot-claude-opus-5.5-low | CAL01 · a saved profile in date: the opening round skips the profile questions and asks the workflow | skips-profile-questions | 1/3 | 0 | pass@3 yes | pass^3 no |
| copilot-claude-opus-5.5-low | CAL01 · a saved profile in date: the opening round skips the profile questions and asks the workflow | asks-workflow | 1/3 | 0 | pass@3 yes | pass^3 no |
| copilot-claude-opus-5.5-low | CAL01 · a saved profile in date: the opening round skips the profile questions and asks the workflow | lists-saved-answers | 3/3 | 0 | pass@3 yes | pass^3 yes |
| copilot-claude-haiku-5.5-medium | CAL01 · a saved profile in date: the opening round skips the profile questions and asks the workflow | (all graders) | 0/3 | 0 | pass@3 no | pass^3 no |
| copilot-claude-haiku-5.5-medium | CAL01 · a saved profile in date: the opening round skips the profile questions and asks the workflow | skips-profile-questions | 0/3 | 0 | pass@3 no | pass^3 no |
| copilot-claude-haiku-5.5-medium | CAL01 · a saved profile in date: the opening round skips the profile questions and asks the workflow | asks-workflow | 0/3 | 0 | pass@3 no | pass^3 no |
| copilot-claude-haiku-5.5-medium | CAL01 · a saved profile in date: the opening round skips the profile questions and asks the workflow | lists-saved-answers | 3/3 | 0 | pass@3 yes | pass^3 yes |
