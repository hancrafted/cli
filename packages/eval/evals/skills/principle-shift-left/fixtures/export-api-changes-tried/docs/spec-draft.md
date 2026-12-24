# Draft spec: customer reporting on the export API

Status: draft

## Goal

Figures on the customer dashboard that are no more than 15 minutes old, in time for the sales demo in three weeks. Today the nightly reload leaves them a day old.

## Approach

1. A sync job runs every 15 minutes, asks the export API for the customers changed since its last pull, 500 a page, and applies them to our storage.
2. Storage keeps one row per customer and can apply a batch of rows without replacing the table.
3. The dashboard shows the number of customers, the customers per country and the customers new this month.
4. An alert is raised when the newest data is more than one hour old.
5. The nightly reload is switched off once the sync job is live.

## Acceptance criteria

- A customer changed at the vendor shows the change on the dashboard within 15 minutes.
- A failed pull raises an alert.
