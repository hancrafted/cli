# Accepted shortcuts

Each entry records an accepted shortcut: its cost, how to undo it, and the unit that removes it. HCODE-006 section 2 requires the removing unit to be open in `hancrafted-monorepo.todo.md`.

## D2 Copilot adapter allows every bash command

- Where: `packages/eval/evals/harness/adapters/copilot.ts`, the `shell(bash:*)` rule in `ANY_BASH_COMMAND`, for a run with a single skill. A run with a skill collection does not get it.
- What: a live Copilot run may start any `bash` command, not only the installed skill's scripts. The shortcut was accepted in the skills repository, whose harness this one replaces, and is tracked there as https://github.com/hancrafted/skills/issues/255.
- Cost: a live run can reach through `bash -c` or a script of its own a command that no other rule allows. Whether the `git push`, `git config` and `git remote` deny rules still apply inside such a command has not been measured.
- Undo: replace the rule with one rule per script, `shell(bash .github/skills/<skill>/scripts/<script>:*)`, once Copilot matches a rule that names a script path.
- Evidence: on Copilot 1.0.129 the per-script rule never matches and every skill script is denied, while `shell(bash:*)` works.
- Removing unit: U9, once a live Copilot run starts a skill script under a rule that names it.
