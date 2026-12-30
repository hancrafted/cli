# Wet beds are not watered

<!-- Template guidance for the agent. Fill each section from the intent, the Explore findings and the Refiner's answers.
A section marked "Must-have" is never published empty: `scripts/coverage.sh` lists the ones still empty.
Tag every looked-up fact `checked: <path or source>` or `assumption`. Write in the project's glossary words.
Remove these comments only when publishing. The Template map's domain guidance per section adds to them. -->

## Problem Statement

<!-- Must-have. The problem the ticket solves, from the user's perspective, in the problem space. Who has it, when, and what it costs them.
Not the reason this spec is being written, and no solution in it. Source: the approved intent statement. -->

The gardeners of the shared greenhouse replace about ten plants a week. The schedule waters a bed also when its soil is still wet, and the roots rot. Most beds are planted in March, so the losses grow from then on.

## Solution Description

<!-- Must-have. What the solution does, from the user's perspective: the target state. Where it replaces something, describe the new behaviour, not the old.
Say what the user sees and does, not how it is built. Source: the intent and Explore. -->

When the start time of a grown bed comes and its soil is wet, the controller skips the watering. A bed counts as wet when every sensor in it reads 60 percent or more, the value from which the panel already says "wet" (`checked: docs/architecture.md`). At most two waterings in a row are skipped. The third runs whatever the sensors read, so that a sensor stuck at "wet" leaves no bed dry.

A grown bed with a sensor that gives no reading is watered as scheduled, and the panel marks the bed "Sensor silent" until every sensor of the bed answers again. The panel lists each skipped watering for seven days. A seedling bed is watered at every start time, as it is today (`checked: docs/architecture.md`).

## User Stories

<!-- Must-have. Cover every aspect of the solution. IDs are stable: never renumber; a removed story keeps its ID, retired.
- **US-1**: As a <actor>, I want <capability>, so that <benefit>. -->

- **US-1**: As a gardener with a grown bed, I want the controller to skip a watering when the soil is still wet, so that the roots do not rot.
- **US-2**: As a gardener with a seedling bed, I want it watered at every start time, so that the seedlings stay wet.
- **US-3**: As a gardener with a grown bed, I want it to get water when a sensor is faulty, so that my plants do not dry out.
- **US-4**: As a gardener, I want to see which bed has a silent sensor, so that I know which sensor needs attention.
- **US-5**: As a gardener, I want to see which waterings were skipped, so that I know why a bed got no water.

## Acceptance Criteria

<!-- Must-have. Checkable statements, each naming the user story it verifies; Given/When/Then where it helps. IDs are stable like story IDs.
- **AC-1** (US-1): Given <context>, when <action>, then <observable outcome>. -->

- **AC-1** (US-1): Given a grown bed whose soil is wet and whose last watering was not skipped, when its start time and its planned duration have passed, then no water has flowed into the bed.
- **AC-2** (US-1): Given a grown bed whose sensors all answer and whose soil is not wet, when its start time comes, then water flows into the bed for its planned duration.
- **AC-3** (US-2): Given a seedling bed whose soil is wet, when its start time comes, then water flows into the bed for its planned duration.
- **AC-4** (US-3): Given a grown bed with a sensor that gives no reading, when its start time comes, then water flows into the bed for its planned duration.
- **AC-5** (US-4): Given a grown bed with a sensor that gave no reading at the start time, when a gardener looks at the panel after the watering has started, then the bed carries the mark "Sensor silent".
- **AC-6** (US-4): Given a bed with the mark "Sensor silent", when every sensor of the bed has answered at a later start time, then the bed no longer carries the mark.
- **AC-7** (US-5): Given a skipped watering, when a gardener looks at the panel less than seven days later, then the panel lists the watering with the bed, the start time and the readings.
- **AC-8** (US-1): Given the first three months after the release, when the coordinator counts the inspections of grown beds with the finding "Waterlogged", then they are fewer than 1 in 20 of all inspections of grown beds in that time.
- **AC-9** (US-3): Given a grown bed whose soil stays wet, when three start times have passed after a watering, then no water has flowed into the bed at the first two, and water has flowed for its planned duration at the third.

## NFRs (Technical Details)

<!-- Must-have. Qualities the solution must meet, with numbers where there are any: availability, compatibility, data migration, accessibility, other.
Leave an item blank in the draft when the Session has no answer. Ask about it before Review. Use "None identified." only when the Session establishes that no requirement applies. -->

- **Security:** None identified, because the change handles no personal data, and the panel has no connection to another network (`checked: docs/architecture.md`).
- **Performance:** The check delays a watering by ten seconds at most. The delays of several beds do not add up, because `schedule` runs each bed on its own (`checked: docs/architecture.md`).

## Implementation Decisions

<!-- Optional for a small ticket; fill it when the Refiner or the code forced a decision.
- Modules to build or change, and their interfaces
- Data shapes, schema changes, API contracts
- Architectural decisions, and deviations from existing behaviour (old, new, why)
No file paths or code snippets: they go stale. Tag each fact checked or assumption. -->

- `schedule` makes the check, and only for grown beds. `Bed` already holds the kind (`checked: docs/architecture.md`).
- At the start time, `schedule` asks every sensor of the bed for a reading. A sensor answers a request within five seconds (`checked: docs/architecture.md`). `schedule` waits ten seconds at most, and a sensor that has not answered by then counts as silent.
- The four long beds have two sensors each (`checked: docs/architecture.md`). A long bed counts as wet only when both read 60 percent or more, so it is watered when one end is dry.
- `schedule` writes each skipped watering, with its readings, and each silent sensor to `journal`, which stores the events of the controller with their time (`checked: docs/architecture.md`). The panel takes its list and its mark from there.
- `schedule` counts the skips in a row from `journal`.
- `schedule` still asks `valves` to open the valve, because no other module moves one (`checked: docs/decision-records/0001-only-valves-opens-a-valve.md`).
- Deviation: a sensor of a grown bed gives one more reading a day, at the start time, although each sensor gives only one an hour to save its battery (`checked: docs/decision-records/0002-one-sensor-reading-an-hour.md`). Why: gardeners also water by hand (`checked: docs/architecture.md`), and the last hourly reading can be too old to show it. A bed has one start time a day (`checked: docs/architecture.md`), so the price is 25 readings a day instead of 24. A battery still outlasts the season of nine months, because it lasts about 12 months at 24 readings a day (`checked: docs/decision-records/0002-one-sensor-reading-an-hour.md`).
- The panel lists a skipped watering for seven days, so that a gardener who comes once a week sees it. That every gardener comes at least once a week is an `assumption`. The number of days is a setting, and a changed setting takes effect without a release (`checked: docs/architecture.md`).

## Test Definition

<!-- Must-have. What a good test is here: external behaviour, not implementation details.
- The seams, and which modules are tested at each
- Coverage: which seam covers which acceptance criterion and NFR
- Prior art: similar tests in the codebase
- When verification is owned: a proof layer per acceptance criterion (trust pyramid: codebase, static analysis, verification, prose, human review). A missing proof tool becomes a Story that uses `/create-verification-skill` or `/create-formal-verification-skill` (pstack). -->

- Seam: the whole controller, started with a clock that the test sets and the model greenhouse, which gives the readings that a test sets, silences sensors and records when water flows into each bed (`checked: docs/architecture.md`). It covers every criterion except AC-8, and it covers Performance. Security needs no test, because nothing changes there.
- AC-1: the test sets a grown bed to 60 percent, and a long bed to 60 percent at both ends. It checks that no water flows into either.
- AC-2: the test sets a grown bed to 59 percent, and a long bed to 80 percent at one end and 59 percent at the other. It checks that water flows into both for the planned duration.
- AC-3: the test sets a seedling bed to 80 percent and checks that water flows into it for the planned duration.
- AC-4 and Performance: the test sets a grown bed to 80 percent and silences its sensor. On a long bed it silences one sensor while the other reads 80 percent. Both beds have the same start time. It checks for each that water starts to flow ten seconds after the start time at the latest, and flows for the planned duration.
- AC-5 and AC-6: the test silences a sensor and reads the mark on the panel. Then it lets the sensor answer again and reads the panel after the next start time. On a long bed it silences both sensors, lets one answer at the next start time and the other at the one after, and checks that the mark goes only then.
- AC-7: the test looks for the bed's name, the start time and the readings in the list on the panel, on the day of the skip and six days later.
- AC-8 is observed after the release: the coordinator inspects every bed once a week and records the finding (`checked: docs/architecture.md`).
- AC-9: the test lets a grown bed be watered once at 30 percent. Then it keeps the bed at 80 percent, lets three start times pass and checks the flow at each.
- Prior art: the tests of the controller already use this clock and this model greenhouse (`checked: docs/architecture.md`).

## Out of Scope

<!-- Must-have. What this spec deliberately does not cover, each with a pointer to where it is handled, if anywhere. "None identified." when nothing was ruled out. -->

- Changes to start times and durations: intent line 8. The gardeners set them on the panel, as they do today (`checked: docs/architecture.md`).
- Weather forecasts: intent line 8.
- Fertiliser: intent line 8.

## Open Questions

<!-- Must-have. Numbered questions someone can answer, each marked blocking or non-blocking, and the behaviour it affects.
1. **Blocking**: <question>
"None identified." when there are none (no numbered items). -->

1. **Non-blocking**: Does the list of skipped waterings also name the last watering of the bed? Affects the text of the list on the panel. The coordinator answers it by 20 January; until then, the list names only the bed, the start time and the readings.
