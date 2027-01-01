---
title: Shared glossary
description: The words that all domains share, such as Factory Workflow and Quality Gate. Read it before you name one of these concepts.
type: glossary
---

# Shared glossary

The words of the Agentic Factory that no single domain owns.

## Language

**Agentic Factory**:
the CLI, the skills and the workflows that together produce a verified result for a complex task, on one machine or spread over several through an issue tracker such as GitHub. Analogous to a plant with its machines, manuals and production routings.
_Avoid_: platform, framework

**Factory Workflow**:
the stages and jobs that lead from a complex task to a verified result. A job in it can be a workflow itself. Analogous to a production routing.
_Avoid_: pipeline, process

**Workflow Stage**:
a group of jobs in a **Factory Workflow** that belong together. Analogous to a section of a production line.
_Avoid_: phase, step

**Workflow Job**:
the unit of work that one agent takes. It has a contract, a state and gates. Analogous to an operation in a production routing.
_Avoid_: task, assignment

**Job Contract**:
what a **Workflow Job** needs and what it must deliver, written down so that another agent can check it. Analogous to a technical drawing with its tolerances.
_Avoid_: agreement, brief

**Quality Gate**:
a check that a result must pass before the work goes on. A command, an agent or a person decides it. Analogous to an inspection between two operations.
_Avoid_: checkpoint, approval step

**Acceptance suite**:
the tests that prove the intended behaviour of a package or a tooling folder through its public interface, written before the implementation, as mechanical checks or agent evals, in its folder `acceptance/`. Analogous to the acceptance test of a machine before it goes into production.
_Avoid_: end-to-end suite

**Gap test**:
an Acceptance case that states wanted behaviour and fails today. The change that closes the gap removes its mark.
_Avoid_: pending test, todo test

**Package approved**:
the Maintainer has approved all Acceptance cases of a package, so its inside may change without a further question.
_Avoid_: locked package

**Nested config**:
a `hancrafted.config.yaml` in a folder below the root config. It alone governs the files of its folder.
_Avoid_: child config, override

**Eject**:
to copy a part of hancrafted into another repository, so that it runs there without the CLI.
_Avoid_: export, vendor

**Maintainer**:
the person who decides about this repository: approves terms, ADRs and decision records, and signs the foundation documents. A skill that is used in other repositories can define the word for itself.
_Avoid_: owner, admin

**Trust Ladder**:
how far one kind of **Workflow Job** can do without the expensive layers of checking, above all without human review (PV-05 trust-ladder). Analogous to inspecting fewer parts once a production process has proven itself.
_Avoid_: autonomy level, maturity level

**Tenet**:
a rule in a vision, with an ID, that guides people and agents when they make a decision.
_Avoid_: principle, guideline

**Agent harness**:
a program that runs an agent and owns the model, the tools, the permissions and the session, such as Claude Code or Copilot CLI. It has rules of its own, which a command of this repository adds to and does not replace.
_Avoid_: host harness, the harness, agent host, agent runtime, wrapper, IDE
