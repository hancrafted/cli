---
type: decision-record
title: Workflows and ticket types are separate in the Template map
status: accepted
---

# Workflows and ticket types are separate in the Template map

The Maintainer approved this on 2026-12-08, in the refine Session for epic #141. The 0.2.0 Template map mixed workflows with ticket types: Bug, Feature and Change Request entries each carried a Template and an issue type. In rib, a Feature or Change Request is published as a Story or an Epic, so the mapping lived in an Override. Terms: [Refine glossary](../../../skills/refine/GLOSSARY.md).

## Decisions

1. **Two sections.** `TEMPLATE-MAP.md` has Workflows (signals, Intent `interview` or `skip`, extra Must-haves) and Ticket types (Template path, tracker issue type, parent rule, `Serves:`, optional extra Must-haves, domain guidance).
2. **Two questions.** Calibration picks the workflow (C2); Intent asks the ticket type last, offering only the types whose `Serves:` lists the workflow, and decides it when only one does.
3. **Checked.** `scripts/serves.sh` exits 1 for a pair the map does not allow; refine asks again and drafts nothing.
4. **Data, not prose.** A project's workflow → ticket-type mapping is the `Serves:` field, never an Override.

## Considered options

- **Keep one entry per use case.** Rejected: every project whose tracker has no Feature or Change Request issue type needs an Override.
- **Infer the ticket type from signals in Spec.** Rejected: rib's dogfood showed the Refiner picks it reliably once the workflow is settled.

## Consequences

- Home migration splits a 0.2.0 map, merging entries with the same issue type and Template into one ticket type.
- A workflow no ticket type serves blocks Spec; Project setup checks one pair per workflow.
