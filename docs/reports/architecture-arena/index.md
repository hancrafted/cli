---
title: The architecture arena
description: The three designs that competed in December 2026 before this repository was built, and the verdict. Open it to see why another design was rejected.
type: index
---

# The architecture arena

Three agents designed the repository independently, and a fourth one compared the results. The winner became the base of
the [architecture sketch](../architecture-sketch.md).

<!-- indexes:start -->

- [Candidate 1: rejected alternatives](candidate-1-rationale.md) - What the author of candidate 1 considered and rejected, such as a single package, a Git port and a scheduler daemon.
- [Candidate 1: nine packages with a types-only kernel](candidate-1-sketch.md) - The design that won and became the base of the architecture sketch.
- [Candidate 2: rejected alternatives](candidate-2-rationale.md) - What the author of candidate 2 considered and rejected, such as a port for every effect.
- [Candidate 2: ten packages in three layers](candidate-2-sketch.md) - The runner-up, with three shared ports and direct file access in each domain.
- [Candidate 3: rejected alternatives](candidate-3-rationale.md) - What the author of candidate 3 considered and rejected, such as one shared package and a scheduler inside verify.
- [Candidate 3: twelve packages around a capacity pool](candidate-3-sketch.md) - The design that came last, with packages of their own for git, assets and test helpers.
- [Task and facts for the architecture arena](grounding.md) - The goal, the decisions already made and the facts about the three old repositories that every candidate design started from.
- [Verdict of the architecture arena](judge.md) - The scores of the three candidate designs, why candidate 1 became the base, and what was taken from the other two.

<!-- indexes:end -->
