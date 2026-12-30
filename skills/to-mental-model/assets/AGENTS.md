---
type: agent-guide
generated:
  by: to-mental-model@<version>
  at: <YYYY-MM-DD>
---

# To Mental Model

The skill home of `/to-mental-model`, written by its `scripts/home.sh`. Commit this file.

- `local/`: the user's own files, gitignored by the `.gitignore` inside it. A session in a linked git worktree reads and writes the main checkout's `local/`.
  - `local/profile.md`: which ways of explaining helped this user and which did not. Front matter `type: profile`. It has no `stale_after`, because each entry records what happened.

One entry in `profile.md` for each kind of content:

```markdown
## <kind of content, such as "choice between two designs">

- **Helped:** <the form, and what made it work>
- **Did not help:** <the form, and what was wrong with it>
- **Example:** <one passage before, and the same passage as it landed>
- **Last saved:** <YYYY-MM-DD>
```

`generated.by` is the version that last ran setup here. When it differs, `scripts/home.sh` updates it.
