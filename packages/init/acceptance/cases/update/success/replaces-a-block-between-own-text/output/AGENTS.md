# Our guide

<!-- harness:begin -->

## Harness rules

- Commit with `/commit`. Build features and fix bugs with `/tdd`, test first.
- Run `npm run verify` before you finish: it runs the checks CI runs.
- Worktrees, branch names and handoffs (any work with more than one agent): the `/drive` skill. Its project state is `docs/drive/`.
- Coding standards: `CODING_STANDARDS.md` lists the harness ADRs in `.archgate/adrs/`. They are binding, and `archgate check` enforces their rules. It also says how the optional ADR packs are chosen and kept.
- Grilling rounds (`/grilling`, `/grill-with-docs`, `/wayfinder`): read `docs/agents/grilling-format.md` first; it overrides the round format of the skill. In a voice session, read `docs/agents/grilling-voice.md`.

## Decision records and glossary

When `/domain-modeling` or another engineering skill says "ADR" or `docs/adr/`, it means a decision record. Write it to `docs/decision-records/` with the frontmatter `type: decision-record` and `title`. Keep `type: glossary` in the frontmatter of `GLOSSARY.md`. Engineering skills never write into `.archgate/adrs/`. See `docs/agents/domain.md`.

## Agent skills

- **Issue tracker**: GitHub Issues through the `gh` CLI. See `docs/agents/issue-tracker.md`.
- **Triage labels**: the default vocabulary (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.
- **Domain docs**: single-context, one `GLOSSARY.md` and `docs/decision-records/` at the repo root. See `docs/agents/domain.md`.

<!-- harness:end -->

Ask Kim first.
