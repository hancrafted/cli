---
type: template-map
stale_after: 2027-06-08
---

# Template map

<!-- Template map for hancrafted/skills. Owned by the Maintainer (Han Che).
The Spec Phase reads it: it matches the Source against each entry's signals, proposes the entry, and the Refiner confirms it.
A Template (`SPEC.md`, `BUG.md`) gives basic guidance per section; this map holds what only this project knows.

Each entry is an H2 named for the use case and carries these fields, in this order:
- **Use case:** one sentence on what the ticket is for.
- **Signals:** what in the Source points to this entry: words, ticket type, labels, scope.
- **Template path:** `assets/SPEC.md` for a shipped Template (`assets/` paths resolve in the installed skill folder), or a repo path for a project one (resolves from the repo root).
- **Tracker issue type:** the issue type the tracker creates, as its Tracker contract names it.
- **Parent rule:** whether the ticket needs a parent, which kind, and what to do when none exists.
- **Extra Must-haves:** sections or fields this project requires beyond the Template's own; the Spec Phase treats them as Must-haves and passes their section titles to `coverage.sh` as extra arguments.
- **Domain guidance:** per Template section, what only this project knows (glossary words, modules, naming, limits).

To add a use case (Story, Epic), copy an entry, change every field, and point Template path at a project Template that carries `<!-- Must-have. ... -->` markers. -->

## Bug

- **Use case:** something that worked, or was specified, is wrong.
- **Signals:** "broken", "error", "regression", "should but does not", an error message or stack trace, a Source of issue type Bug.
- **Template path:** `assets/BUG.md`
- **Tracker issue type:** plain GitHub issue, no label (see `docs/agents/issue-tracker.md`)
- **Parent rule:** none required; link the related issue as `Part of #<n>` when the Source names one.
- **Extra Must-haves:** none.
- **Domain guidance:**
  - Environment: <!-- the project's environments, tenants and where versions are shown -->
  - Affected Area: <!-- the module names the project uses -->
  - Severity / Impact: <!-- what Critical, Major, Minor and Trivial mean here -->

## Feature

- **Use case:** new behaviour for users.
- **Signals:** "add", "allow users to", "new", a user need with no existing behaviour, a Source of issue type Story or Feature.
- **Template path:** `assets/SPEC.md`
- **Tracker issue type:** plain GitHub issue, no label (see `docs/agents/issue-tracker.md`)
- **Parent rule:** none required; make it a sub-issue of a parent the Source names.
- **Extra Must-haves:** none.
- **Domain guidance:**
  - Problem Statement: <!-- who the users are in this domain -->
  - NFRs (Technical Details): <!-- the project's security, performance and compliance baselines -->
  - Test Definition: <!-- the project's test seams and prior art -->

## Change Request

- **Use case:** a change to behaviour that exists and works as built.
- **Signals:** "change", "instead of", "replace", "rename", "update the rule", behaviour the Source calls correct today.
- **Template path:** `assets/SPEC.md`
- **Tracker issue type:** plain GitHub issue, no label (see `docs/agents/issue-tracker.md`)
- **Parent rule:** none required; link the issue whose behaviour changes when one exists.
- **Extra Must-haves:** Solution Description states the old behaviour, the new behaviour and why; Implementation Decisions lists the deviation.
- **Domain guidance:**
  - Solution Description: <!-- where the current behaviour is documented -->
  - Out of Scope: <!-- migrations and consumers that stay as they are -->

<!-- Add Story and Epic entries the same way. A Story usually reuses `assets/SPEC.md` with a parent Epic as its parent rule; an Epic uses a project Template that lists its stories instead of Acceptance Criteria. -->
