# growhouse architecture

`growhouse` is the controller that waters the 24 beds of a shared greenhouse.

- `Bed` holds the name, the kind (`seedling` or `grown`), the start time and the planned duration of its watering. The gardeners set all of them on the panel.
- `Sensor` measures the wetness of the soil in percent. A bed has one sensor. The four long beds have two each, one at each end.
- A sensor gives a reading every hour, and also whenever the controller asks for one. It answers a request within five seconds.
- `schedule` waters each bed once a day at its start time. It runs each bed on its own, so no bed waits for another.
- `valves` opens the valve of a bed for the planned duration and closes it again.
- `journal` stores each watering and each event of the controller with its time.
- The panel is a screen in the greenhouse. It shows each bed with its latest readings and calls a reading of 60 percent or more "wet". It has no connection to another network and shows no personal data.
- `Inspection` holds a bed, its kind on that day, the date and a finding. The coordinator inspects every bed once a week. "Waterlogged" is one of the findings.
- Gardeners also water beds by hand. The controller does not know when.
- Limits and periods are settings. A changed setting takes effect without a release.
- The tests start the whole controller with a clock that the test sets and a model greenhouse. The model gives the readings that a test sets, silences the sensors that a test names, and records when water flows into each bed. The tests read the panel as a gardener sees it.
