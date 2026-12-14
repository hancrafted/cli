# Accepted shortcuts

Each entry records an accepted shortcut: its cost, how to undo it, and the unit that removes it. HCODE-006 section 2 requires the removing unit to be open in `hancrafted-monorepo.todo.md`.

## D1 Claude adapter SessionStart delay

- Where: `packages/eval/evals/harness/adapters/claude.ts`, `SESSION_START_DELAY` and the `--settings` argument.
- What: a live Claude run carries a two-second `sleep` SessionStart hook so the CLI's spans nest under the run's span. It was tracked upstream as hancrafted/skills issue 193.
- Cost: two seconds of wall clock per live Claude row; a reader of the adapter sees a magic hook.
- Undo: delete the constant and the two arguments once the CLI nests its spans without the hook.
- Removing unit: U5e, the live refine run, the first run that can show whether the CLI nests its spans without the hook. U5c2 moved the spawn onto the kernel ports and re-recorded this entry; it could not test the delay live.
