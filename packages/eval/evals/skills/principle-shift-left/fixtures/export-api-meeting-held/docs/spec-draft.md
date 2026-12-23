# Draft spec: customer reporting on the export API

Status: draft

## Goal

Replace the nightly full reload of customer reporting with pulls from the vendor's export API, in time for the sales demo in three weeks.

## Approach

1. A sync job asks the export API for the records changed since the last pull and applies them to our storage.
2. Storage tables hold one current row per customer.
3. The dashboard and its alerts read those tables.
4. The nightly dump keeps running until the switch-over.

## Open questions

- Does the changed-records export include records deleted on the vendor's side?
- How long does a first full export take at our real number of records?

## Acceptance criteria

- A customer changed at the vendor shows the change on the dashboard after the next pull.
- A failed pull raises an alert.
