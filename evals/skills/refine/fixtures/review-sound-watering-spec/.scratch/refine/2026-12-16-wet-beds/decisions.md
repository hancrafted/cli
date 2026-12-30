# Decisions

- Calibration: workflow Feature (C1) and concerns Product + Engineering (C2). Decided by the Refiner.
- Calibration: Session language English, inferred from the Refiner's messages. Decided by refine without asking.
- Intent: the eight numbered lines under `## Intent (final)` are approved with "approved". Decided by the Refiner.
- Ticket type: Story, which serves Feature (`serves.sh` exit 0). Decided by the Refiner.
- Explore Q1: soil counts as wet from a reading of 60 percent on. Decided by the Refiner.
- Explore Q2: at most two waterings in a row are skipped, and the third runs whatever the sensors read. Decided by the Refiner.
- Explore Q3: a bed with a sensor that gives no reading is watered, and the panel marks it "Sensor silent" until every sensor of the bed answers again. Decided by the Refiner.
- Explore Q4: the coordinator counts the inspections of grown beds with the finding "Waterlogged" three months after the release. Decided by the Refiner.
- Explore Q5: the sensors are read at the start time of the bed, a deviation from decision record 0002. Decided by the Refiner.
- Explore Q6: the panel lists each skipped watering with the bed, the start time and the readings, for seven days. Decided by the Refiner.
- Explore Q7: a long bed counts as wet only when both of its sensors read 60 percent or more. Decided by the Refiner.
- Explore: the close was approved with "approved". Decided by the Refiner.
- Spec: Template `assets/SPEC.md` for the Story, serving Feature; no extra Must-haves. Decided by refine without asking, left uncontested.
- Spec: route, a local ticket file under `tickets/`, as `docs/agents/issue-tracker.md` says. Decided by the Refiner.
- Spec: parent, none; the Story parent rule needs none for a Feature and the Source names none. Decided by the Refiner.
- Spec: test seam, the whole controller with a set clock and the model greenhouse. Decided by the Refiner.
- Spec: `coverage.sh` exits 0 on `spec.md`. Checked by refine.
