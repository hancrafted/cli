# Decision log: customer reporting

## 2026-11-17: Report from our own storage

The dashboard reads our tables, never the vendor directly, so a vendor outage does not take reporting down.

## 2026-11-24: Move off the nightly dump

Pull from the vendor's export API in place of the nightly reload. The reload takes most of the night and leaves the figures a day old.

## 2026-12-08: Figures no older than 15 minutes

Sales demo in three weeks. The dashboard has to follow the vendor during the day.
