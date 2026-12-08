---
type: template-map
stale_after: 2027-06-08
---

# Template map

<!-- Seed. Project setup copies this file to `docs/agents/skill-home/refine/TEMPLATE-MAP.md` and fills it for the project. Owned by the Maintainer.
Calibration offers the Workflows (C1); Intent asks the ticket type among the Ticket types whose `Serves:` lists that workflow; Spec drafts from the ticket type's Template. `bash scripts/serves.sh` checks the pair.
A Template (`SPEC.md`, `BUG.md`) gives basic guidance per section; this map holds what only this project knows.

Workflows: one H3 per kind of work, with these fields in order:
- **Signals:** what in the Source points to this workflow: words, the Source's issue type, labels, scope. A Source's issue type is only a hint.
- **Intent:** `interview` (run the bound skill) or `skip` (the numbered Source summary is the intent).
- **Extra Must-haves:** sections this workflow requires beyond the Template's own; Spec passes their titles to `coverage.sh` as extra arguments.

Ticket types: one H3 per tracker issue type refine publishes, with these fields in order:
- **Use case:** one sentence on what the ticket is for.
- **Template path:** `assets/SPEC.md` for a shipped Template (resolves in the installed skill), or a home-relative path such as `templates/story.md`.
- **Tracker issue type:** the issue type the tracker creates, as its Tracker contract names it.
- **Parent rule:** whether the ticket needs a parent, which kind, and what to do when none exists.
- **Serves:** the workflows this ticket type may carry, comma-separated, as named in Workflows.
- **Extra Must-haves:** optional; sections this ticket type requires beyond its Template's own.
- **Domain guidance:** per Template section, what only this project knows (glossary words, modules, naming, limits). -->

## Workflows

### Bug

- **Signals:** "broken", "error", "regression", "should but does not", an error message or stack trace; behaviour is wrong against the documentation, an earlier version or obvious intent.
- **Intent:** skip
- **Extra Must-haves:** none.

### Feature

- **Signals:** "add", "allow users to", "new"; the product cannot do it at all, or the Source is an idea that names no existing behaviour.
- **Intent:** interview
- **Extra Must-haves:** none.

### Change Request

- **Signals:** "change", "instead of", "replace", "rename", "update the rule"; behaviour works as designed and the Source asks to change it.
- **Intent:** interview
- **Extra Must-haves:** Solution Description states the old behaviour, the new behaviour and why; Implementation Decisions lists the deviation.

## Ticket types

### Bug

- **Use case:** something that worked, or was specified, is wrong.
- **Template path:** `assets/BUG.md`
- **Tracker issue type:** Bug
- **Parent rule:** none required; link the related Story or Epic when the Source names one.
- **Serves:** Bug
- **Domain guidance:**
  - Environment: <!-- the project's environments, tenants and where versions are shown -->
  - Affected Area: <!-- the module names the project uses -->
  - Severity / Impact: <!-- what Critical, Major, Minor and Trivial mean here -->

### Story

- **Use case:** one user-facing change a team delivers in one go.
- **Template path:** `assets/SPEC.md`
- **Tracker issue type:** Story
- **Parent rule:** a parent Epic is expected; ask the Refiner for its key, or record `assumption: no parent`.
- **Serves:** Feature, Change Request
- **Domain guidance:**
  - Problem Statement: <!-- who the users are in this domain -->
  - NFRs (Technical Details): <!-- the project's security, performance and compliance baselines -->
  - Test Definition: <!-- the project's test seams and prior art -->

### Epic

- **Use case:** a change too large for one Story, delivered as several.
- **Template path:** `assets/SPEC.md`
- **Tracker issue type:** Epic
- **Parent rule:** none required; link an initiative when the Refiner names one.
- **Serves:** Feature, Change Request
- **Extra Must-haves:** Stories, each a vertical slice that is verifiable on its own and sized for one fresh context window, prefactoring first, with blocking edges (`blocked by`) in build order.
- **Domain guidance:**
  - Solution Description: <!-- where the current behaviour is documented -->
  - Out of Scope: <!-- migrations and consumers that stay as they are -->
