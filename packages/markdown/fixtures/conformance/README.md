# Conformance fixtures

These are spec, written from the behaviour a user sees and never from the code. Changing an
expected file is a contract change, not a test fix. `src/packages/cli/tests/conformance.test.ts` runs
`hancrafted markdown` inside every folder holding an `expected-*.json` and compares the answer.

- `expected-check.json` is the stdout of a bare `check`; `expected-audit.json` is `audit`.
- `expected-query.json` maps a path to its `query` answer. Array files (`expected-assess.json`, `expected-batch-query.json`, `expected-check-paths.json`) list `{name, args, code, stdout, stderr}`.
- `expected-governance.json` lists the cases that pass (`governed`) or that no rule reaches (`ungoverned`). A case in neither list must fail in `expected-check.json`.
- `expected-rejection.json` is the `result` of a config the loader refuses; `expected-check-response.json` freezes the whole envelope.
- An accepted folder MUST carry `expected-check.json` and `expected-governance.json`; a rejected folder MUST carry `expected-rejection.json` and `expected-check-response.json`. Any other `expected-*.json` name, an empty expected file, or a folder with a config and no expected file fails the suite.
- `rejected-config/<module>__<behaviour>/` holds one refused config per `CONFIG_*` code (the suite fails if a code has no case).
