---
title: How this repository works today
description: What to run after a change, where the source of a generated file is, and how to write a tenet or a principle. Open it before you change a document, an ADR, a skill or a config.
type: index
---

# How this repository works today

<!-- indexes:start -->

- [Change this repository](change-this-repository.md) - Which file is the source of each generated one, what to run after a change to a document, an ADR, a skill, a zone or a vision, and how the live check of the visions works.
- [Run a check](run-a-check.md) - How hancrafted runs an untrusted check script twice in a sandbox without a network, what `trusted` means, what makes its result unusable, how to give it a time limit, what the script gets, which acts nobody sees, and what an output can still tell about this Mac. Read it before you write a check, prepare a copy for one or rely on its result.
- [Run an agent in isolation](run-an-agent-isolated.md) - What an agent run in a throwaway copy of a repository is protected from, what it is not, how it signs in, which hosts it reaches and how to run the live check. Read it before you give such a run a task, a repository, a token or a new host.
- [What an agent run reports](what-an-agent-run-reports.md) - The duration, tokens and cost that `agentHarness.run` answers for each agent CLI, which field of the CLI each number comes from and when it is absent. Read it before you compare runs by these numbers or change how a run is read.
- [Write a tenet or a principle](write-a-tenet-or-a-principle.md) - The form of a tenet in a vision and of a collaboration principle, with the questions that a principle must answer. Read it before you add or change one of them.

<!-- indexes:end -->
