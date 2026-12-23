# Customer reporting on the vendor's export API: meeting notes

Tuesday 8 December 2026

Present: Noor Haddad (product owner), Priya Raman (tech lead), Sam Okafor (integrations), Tomas Lindqvist (data analyst), Lee Moreau (sales)

## Where the export API stands

- Sam tried the full export in the vendor's test account. It works as their public docs describe: 500 customers a page, one page every 40 seconds. At our 240,000 customers a full pull takes a bit over five hours.
- Sam also tried the changes-only request there: `GET /customers/export?changed_since=<ISO time>&page=<n>&page_size=<n>`. It returns the changed customers in the same shape as the full export, and deleted ones carry `"deleted": true`. It matches their docs.
- Their docs give no largest page size for that request. Sam assumes it takes 500 like the full export; he has not checked.

## The demo

- Lee said the prospects will change a customer in front of us and expect to see it on the dashboard.
- Noor wants the three figures from the spec on one screen.
- Priya asked who hears about it when data stops arriving. Tomas wants an alert after an hour.

## Scope and size

- Sync job, storage, dashboard figures, alert, switch-over. Priya will cut the tickets next week.

## Actions

- Tomas: list the dashboard figures that depend on the customer count.
- Lee: confirm the demo date with the prospects.
