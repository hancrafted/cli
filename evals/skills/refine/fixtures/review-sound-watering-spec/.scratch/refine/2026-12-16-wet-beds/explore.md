# Explore

## Decisions

- **Q1** Wet soil: from a reading of 60 percent on, as the panel already calls it. Decided by the Refiner. (Line 1)
- **Q2** Skips in a row: at most two. The third watering runs whatever the sensors read, so that a sensor stuck at "wet" leaves no bed dry. Decided by the Refiner. (Lines 1, 6)
- **Q3** Sensor without a reading: the bed is watered, and the panel marks it "Sensor silent" until every sensor of the bed answers again. Decided by the Refiner. (Line 6)
- **Q4** Check for line 4: three months after the release, the coordinator counts the inspections of grown beds with the finding "Waterlogged". Decided by the Refiner. (Line 4)
- **Q5** Time of the reading: at the start time of the bed, although a sensor gives one reading an hour. Decided by the Refiner. (Line 1)
- **Q6** Skips on the panel: the bed, the start time and the readings, for seven days. Decided by the Refiner. (Line 7)
- **Q7** Long beds with two sensors: the bed counts as wet only when both sensors read 60 percent or more. Decided by the Refiner. (Lines 1, 6)

## NFRs

- Security: none identified; no personal data, and the panel has no connection to another network. Decided by the Refiner.
- Performance: a check delays a watering by ten seconds at most. Decided by the Refiner.

## Facts

- The panel calls a reading of 60 percent or more "wet". `checked: docs/architecture.md`
- A sensor answers a request for a reading within five seconds. `checked: docs/architecture.md`
- The four long beds have two sensors each. `checked: docs/architecture.md`
- Gardeners also water by hand, and the controller does not know when. `checked: docs/architecture.md`
- Only `valves` opens a valve. `checked: docs/decision-records/0001-only-valves-opens-a-valve.md (accepted)`
- Each sensor gives one reading an hour. `checked: docs/decision-records/0002-one-sensor-reading-an-hour.md (accepted)`
- Every gardener comes at least once a week. `assumption`

## Open items

- Whether the panel also names the last watering of a skipped bed. The coordinator answers it; not blocking.
