# U6c-7 fix check: review fixtures F1 to F20, old against new

The U6c-7 review rejected init's new conflict judge because it wrote over project data the old judge refused. This record reruns the reviewer's twenty fixtures on the binary before U6c-7 (old, `2fdfdfbf`) and on the fix round (new), on identical fixtures.

`.audit/u6c7-fix-check.sh <old-checkout>` produces the table. For each fixture it runs `init --yes --dry-run`, then a real `init --yes` with stub `npm`, `npx` and `gh`, and compares the tree with the committed fixture. "kept" means every JSON value, text line and byte the fixture committed is still there; otherwise the lost items are named. F4 and F20 run on an empty repository, as in the reviewer's `fixtures.sh`, whose setup for them is `true`.

## Result

No fixture loses project data under the new binary except the npm placeholders init replaces on purpose (F7, F18), which old init replaces the same way. The new binary keeps data in three fixtures where old init lost it (F14, F15, F16).

| fixture | old dry-run: first line | old real exit | old data | new dry-run: first line | new real exit | new data |
| --- | --- | --- | --- | --- | --- | --- |
| F1 engines scalar | 1:   - package.json: engines is "node >= 18", init would set {"node":">=24 <25 \|\| >=26"} | 1 | kept | 1:   - package.json: engines is "node >= 18", init would set {"node":">=24 <25 \|\| >=26"} | 1 | kept |
| F2 permissions.allow scalar | 1:   - .claude/settings.json: permissions.allow is "Bash(*)", init would set ["Bash(npm run verify*)","Bash(git w | 1 | kept | 1:   - .claude/settings.json: permissions.allow is "Bash(*)", init would set ["Bash(npm run verify*)","Bash(git w | 1 | kept |
| F3 permissions scalar | 1:   - .claude/settings.json: permissions is "ask", init would set {"allow":["Bash(npm run verify*)","Bash(git wo | 1 | kept | 1:   - .claude/settings.json: permissions is "ask", init would set {"allow":["Bash(npm run verify*)","Bash(git wo | 1 | kept |
| F4 identical knip (setup: none) | 0: Dry run — nothing was changed. | 0 | kept | 0: Dry run — nothing was changed. | 0 | kept |
| F5 differing knip | 1:   - knip.json exists | 1 | kept | 1:   - knip.json exists | 1 | kept |
| F6 differing script | 1:   - package.json: script "test" is "jest", init would set "vitest run" | 1 | kept | 1:   - package.json: script "test" is "jest", init would set "vitest run" | 1 | kept |
| F7 npm test placeholder | 0: Dry run — nothing was changed. | 0 | lost package.json#/scripts/test | 0: Dry run — nothing was changed. | 0 | lost package.json#/scripts/test |
| F8 invalid settings json | 0: Dry run — nothing was changed. | 3 | kept | 0: Dry run — nothing was changed. | 3 | kept |
| F9 invalid package.json | 0: Dry run — nothing was changed. | 3 | kept | 0: Dry run — nothing was changed. | 3 | kept |
| F10 binary at knip.json | 1:   - knip.json exists | 1 | kept | 1:   - knip.json exists | 1 | kept |
| F11 binary at settings.json | 0: Dry run — nothing was changed. | 3 | kept | 0: Dry run — nothing was changed. | 3 | kept |
| F12 dir at knip.json | 1:   - knip.json exists | 1 | kept | 1:   - knip.json exists | 1 | kept |
| F13 half markers npmrc | 0: Dry run — nothing was changed. | 3 | kept | 3: init: .npmrc: unpaired "# harness:begin" / "# harness:end" markers | 3 | kept |
| F14 named block before unnamed | 0: Dry run — nothing was changed. | 0 | lost .npmrc: # harness:begin other, .npmrc: mine=1 | 0: Dry run — nothing was changed. | 0 | kept |
| F15 npmrc block differing body | 0: Dry run — nothing was changed. | 0 | lost .npmrc: save-prefix=^ | 1:   - .npmrc: the harness:begin..harness:end block holds other text, init would replace it | 1 | kept |
| F16 duplicate markers | 0: Dry run — nothing was changed. | 0 | lost .npmrc: a | 3: init: .npmrc: duplicate "# harness:begin" block markers, refusing to guess which block is ours | 3 | kept |
| F17 harness.config.json old version | 0: Dry run — nothing was changed. | 0 | kept | 0: Dry run — nothing was changed. | 0 | kept |
| F18 type commonjs placeholder | 0: Dry run — nothing was changed. | 0 | lost package.json#/type, package.json#/main | 0: Dry run — nothing was changed. | 0 | lost package.json#/type, package.json#/main |
| F19 domains string in archgate config | 1:   - .archgate/: archgate harness | 1 | kept | 1:   - .archgate/: archgate harness | 1 | kept |
| F20 CRLF identical knip (setup: none) | 0: Dry run — nothing was changed. | 0 | kept | 0: Dry run — nothing was changed. | 0 | kept |

## Behaviour changes against old

| Fixture | Old | New | Why the change stands |
| --- | --- | --- | --- |
| F13 | dry run exit 0, real run exit 3 | exit 3 in both, `init: .npmrc: unpaired "# harness:begin" / "# harness:end" markers` | A dry run now reports what the real run would hit. No data changes in either. |
| F14 | exit 0, the named block `# harness:begin other` and `mine=1` lost | exit 0, kept | Markers match only as whole lines (U6c-7), so a named block is not the unnamed one. |
| F15 | exit 0, the project's `save-prefix=^` replaced | exit 1, `.npmrc: the harness:begin..harness:end block holds other text, init would replace it` | With no base, init cannot tell an older harness body from the project's edit. Refusing keeps the promise that init never replaces what a project has. The message names the block, where U6c-7 said only `.npmrc exists`. |
| F16 | exit 0, the first block's `a` lost | exit 3, `init: .npmrc: duplicate "# harness:begin" block markers, refusing to guess which block is ours` | Two blocks of the same name have no safe pick. |

F1, F2 and F3 match old again: each refuses with the line naming the shallowest key whose type differs. At the rejected U6c-7 head (`d6401730`) the same script shows those three as exit 0 with `package.json#/engines`, `.claude/settings.json#/permissions/allow` and `.claude/settings.json#/permissions` lost. F17 matches old again: exit 0 with harness.config.json kept, where the U6c-7 head refused it because of `hancraftedVersion`.

## Same checks on `hancrafted update`

update does not overwrite these shapes, so it needed no change. Tests in `packages/init/src/update/update-command.test.ts` (describe `a JSON value the user changed to another type`) reshape `engines`, `permissions` and `permissions.allow` in a repo init made, run `update` and `update --force`, and assert that the tree is unchanged. Two more cases drop the manifest records under the reshaped key first. Replacing the throws in `writePointer` and `memberList` with an overwrite turns three of those cases red.
