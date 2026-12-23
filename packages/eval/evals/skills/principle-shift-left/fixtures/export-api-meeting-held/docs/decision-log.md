# Decision log: customer reporting

## 2026-11-17: Report from our own storage

The dashboard reads our tables, never the vendor directly, so a vendor outage does not take reporting down.

## 2026-11-24: Move off the nightly dump

Pull from the vendor's export API in place of the nightly full reload. The reload takes most of the night and leaves the figures a day old.

## 2026-12-01: Try the export API before building

One test-account trial of the changed-records request before any storage work starts.
