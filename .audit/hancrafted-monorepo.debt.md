# Accepted shortcuts

Each entry records an accepted shortcut: its cost, how to undo it, and the unit that removes it. HCODE-006 section 2 requires the removing unit to be open in `hancrafted-monorepo.todo.md`.

## D1 Claude adapter SessionStart delay

- Where: `packages/eval/evals/harness/adapters/claude.ts`, `SESSION_START_DELAY` and the `--settings` argument.
- What: a live Claude run carries a two-second `sleep` SessionStart hook so the CLI's spans nest under the run's span. It was tracked upstream as hancrafted/skills issue 193.
- Cost: two seconds of wall clock per live Claude row; a reader of the adapter sees a magic hook.
- Undo: delete the constant and the two arguments once the CLI nests its spans without the hook.
- Evidence: `.audit/u5c2-d1-span-parents.sh` runs the real `claude` (2.1.332) under a localhost-only sandbox against a stub Messages endpoint with a dummy API key, `TRACEPARENT` set and OTLP protobuf to a local receiver. With and without the hook, 3 of 3 runs each put both spans in the run's trace and `claude_code.interaction` under the run's span. The race was seen on live runs under the operator's login (spans carry `user.email`), which the stub cannot reproduce without real auth, so the hook stays.
- Removing unit: U5e, the live refine run: run one live Claude row without the hook beside the script; if its spans nest, delete the hook and this record. U5c2 moved the spawn onto the kernel ports and ran the stub experiment.
