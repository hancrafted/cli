# Customer reporting on the vendor's export API: meeting notes

Tuesday 8 December 2026

Present: Noor Haddad (product owner), Priya Raman (tech lead), Sam Okafor (integrations), Tomas Lindqvist (data analyst), Lee Moreau (sales)

## Where the trial stands

- Sam tried the export API in the vendor's test account. Asking for the records changed since the last pull works as their docs describe.
- Their docs say nothing about records deleted on their side, and the test account has no way to delete one. So nobody knows whether a deleted customer ever shows up in the changed records.
- Tomas pointed out that, if deletions never arrive, deleted customers stay in our storage and the dashboard counts drift upwards over time.

## What to do about it

- Sam would rather ask the vendor first. Their support usually takes more than a week to answer.
- Lee said the demo in three weeks is promised and the prospects will look at the customer counts.
- Priya asked who would hear about it if the counts were wrong, and suggested keeping the nightly dump running until the switch-over has been checked.
- Noor: we do not wait for the vendor. Build on the changed records now, and I will live with deleted customers lingering until we know more. If it shows up in front of a customer, that one is on me.
- Agreed to keep the nightly dump running until the switch-over.

## Scope and size

- Sync job, storage tables, dashboard, alerts, switch-over. Priya thinks this is too much for one ticket; to be decided when the work is cut.

## Actions

- Sam: send the vendor the question about deletions.
- Tomas: list the dashboard figures that depend on the customer count.
- Lee: confirm the demo date with the prospects.
