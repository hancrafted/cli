# Source

ABC-12 Export timesheets as CSV

Type: Story. Status: In development.

## Problem Statement

Site managers copy a week of timesheets into a spreadsheet by hand before payroll can use them.

## Solution Description

A site manager exports a week of timesheets as one CSV file that payroll opens without changes. Each row holds the employee, the date and the hours.

## Acceptance Criteria

- **AC-1** (US-1): Given a week with timesheets, when the manager exports it, then one CSV file downloads with one row per timesheet.
- **AC-2** (US-1): Given an employee with no hours that week, when the manager exports it, then the file holds no row for them.

## Out of Scope

Exporting more than one week at a time.

## Comments

- mira, 2026-12-08 09:15: Payroll also wants the cost centre in every row.
- tomas, 2026-12-09 14:40: The export button sits on the weekly overview.

## Focus

only the cost centre in every row
