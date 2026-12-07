---
type: decision-record
title: Calibration shapes wording; role routing is explicit
status: accepted
---

# Calibration shapes wording; role routing is explicit

A stored user profile raises agreement sycophancy (Jain et al., CHI '26, arXiv 2509.12517), and novice help gets in experts' way (expertise reversal, Kalyuga 2003). So the Calibration profile changes how things are said, never what is decided; which topics a role decides is a separate, visible Workflow file setting. Terms: [Refine glossary](../../../skills/refine/GLOSSARY.md).

## Decisions

1. **One Calibration round:** familiarity with AI agents; disagreement (push back or flag); what builds trust; reading habit and time; wording and analogies (optional). Role and language are inferred and shown back. Not asked: the goal (Intent's job), domain expertise, learning style (no evidence, Pashler et al. 2008).
2. **Role routing** maps roles to "ask" and "decide-and-explain" topics. Every agent decision is listed with its reason and the Refiner can reclaim it.
3. **Fact tags everywhere:** `checked: <path or source>` or `assumption`; a domain veto goes to `decisions.md`, and, when the project has domain modelling, a proposed glossary term or decision record.

## Considered options

- **Role, analogy domain, language, style sliders.** Rejected: infer what can be inferred; sliders are presentation only.
- **Every Refiner decides everything.** Rejected: a product owner need not pick a test seam.

## Consequences

- A calibration eval checks wording changes and decisions do not.
