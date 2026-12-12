---
type: template-map
stale_after: 2027-06-08
---

# Template map

<!-- Template map for hancrafted/skills. Owned by the Maintainer (Han Che).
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

- **Signals:** "broken", "error", "regression", "should but does not", an error message or stack trace, a Source of issue type Bug.
- **Intent:** skip
- **Extra Must-haves:** none.

### Feature

- **Signals:** "add", "allow users to", "new", a user need with no existing behaviour, a Source of issue type Story or Feature.
- **Intent:** interview
- **Extra Must-haves:** none.

### Change Request

- **Signals:** "change", "instead of", "replace", "rename", "update the rule", behaviour the Source calls correct today.
- **Intent:** interview
- **Extra Must-haves:** Solution Description states the old behaviour, the new behaviour and why; Implementation Decisions lists the deviation.

## Ticket types

### Bug

- **Use case:** something that worked, or was specified, is wrong.
- **Template path:** `assets/BUG.md`
- **Tracker issue type:** plain GitHub issue, no label (see `docs/agents/issue-tracker.md`)
- **Parent rule:** none required; link the related issue as `Part of #<n>` when the Source names one.
- **Serves:** Bug
- **Domain guidance:**
  - Environment: <!-- the project's environments, tenants and where versions are shown -->
  - Affected Area: <!-- the module names the project uses -->
  - Severity / Impact: <!-- what Critical, Major, Minor and Trivial mean here -->

### Story

- **Use case:** new behaviour for users, or a change to behaviour that exists and works as built.
- **Template path:** `assets/SPEC.md`
- **Tracker issue type:** plain GitHub issue, no label (see `docs/agents/issue-tracker.md`)
- **Parent rule:** for a Feature, none required; make it a sub-issue of a parent the Source names. For a Change Request, none required; link the issue whose behaviour changes when one exists.
- **Serves:** Feature, Change Request
- **Domain guidance:**
  - Problem Statement: <!-- who the users are in this domain -->
  - NFRs (Technical Details): <!-- the project's security, performance and compliance baselines -->
  - Test Definition: <!-- the project's test seams and prior art -->
  - Solution Description: <!-- where the current behaviour is documented -->
  - Out of Scope: <!-- migrations and consumers that stay as they are -->

### Epic

- **Use case:** a change too large for one Story, delivered as sub-issues.
- **Template path:** `assets/SPEC.md`
- **Tracker issue type:** plain GitHub issue, no label, with its Stories as sub-issues (see `docs/agents/issue-tracker.md`)
- **Parent rule:** none required.
- **Serves:** Feature, Change Request
- **Extra Must-haves:** Stories, each a vertical slice that is verifiable on its own and sized for one fresh context window, prefactoring first, with blocking edges (`blocked by`) in build order.
