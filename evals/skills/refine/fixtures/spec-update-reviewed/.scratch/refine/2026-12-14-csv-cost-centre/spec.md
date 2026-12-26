# Export timesheets as CSV with the cost centre

## Problem Statement

Site managers copy a week of timesheets into a spreadsheet by hand before payroll can use them. Payroll clerks then add the cost centre by hand, because the export has none. `checked: docs/tickets/ABC-12.md`

## Solution Description

A site manager exports a week of timesheets as one CSV file that payroll opens without changes. Each row holds the employee, the date, the hours and, as the last column, the cost centre.

## User Stories

- **US-1**: As a payroll clerk, I want the cost centre in every exported row, so that I book hours without regrouping them by hand.

## Acceptance Criteria

- **AC-1** (US-1): Given a week with timesheets, when the manager exports it, then every row holds a cost centre in the last column, headed `cost_centre`.
- **AC-2** (US-1): Given a week with timesheets, when the manager exports it, then the employee, date and hours columns are unchanged.

## NFRs (Technical Details)

- **Security:** None identified.
- **Performance:** None identified.

## Test Definition

A test exports a week through the export button and reads the file: external behaviour only.

## Out of Scope

Exporting more than one week at a time. This stays so.

## Open Questions

None identified.

## Previous refinement

### Solution Description

A site manager exports a week of timesheets as one CSV file that payroll opens without changes. Each row holds the employee, the date and the hours.

### Acceptance Criteria

- **AC-1** (US-1): Given a week with timesheets, when the manager exports it, then one CSV file downloads with one row per timesheet.
- **AC-2** (US-1): Given an employee with no hours that week, when the manager exports it, then the file holds no row for them.
