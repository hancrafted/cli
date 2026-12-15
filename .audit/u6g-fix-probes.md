# U6g fix round: review probes on the binary, before and after

before: dist/hancrafted built from 47d168d4 (the U6g tip); after: dist/hancrafted built from 9a6020ee. Both run by `.audit/u6g-fix-probes.sh` on scratch clones of 9a6020ee.

## before

```
P1 keep list: .archgate/config.json,.fallowrc.json,.oxfmtrc.json,.oxlintrc.json,knip.json,package.json,vitest.config.ts,vitest.live.config.ts,vitest.live.setup.ts,vitest.setup.ts,vitest.slow.config.ts
P1 adopt --keep: exit 0
P1 typescript recorded: None
P1 union records: 10
P1 check after removal: exit 1
    create json:package.json#/devDependencies/typescript
    effect npm install --save-dev typescript@7
P2 bare adopt: exit 1
    missing skill:ask-matt
P2 write run --keep: exit 1
    create skill:ask-matt
    conflict edited folder:.agents/skills/ask-matt
        the skills install would put back the version skills-lock.json pins; --force=.agents/skills/ask-matt takes it
P4 bare adopt: exit 1
    missing json:package.json#/scripts/test
P4 adopt --keep incl package.json: exit 0
P4 scripts.test after: None; record: {'policy': 'kept'}
P6 setup adopt --force: exit 0
P6 bare adopt: exit 1
    adopt: 142 match, 4 differs, 3 missing
    adopt: nothing was recorded. Run update --adopt with --keep=<path> for each differing part you own, --force=<path> for each you want replaced by the shipped text, or --force for every differing tool part.
P6 adopt --force=.none: exit 0
P6 files changed: 1; manifest: recorded; gh calls: 1
```

## after

```
P1 keep list: .archgate/config.json,.fallowrc.json,.oxfmtrc.json,.oxlintrc.json,knip.json,package.json,vitest.config.ts,vitest.live.config.ts,vitest.live.setup.ts,vitest.setup.ts,vitest.slow.config.ts
P1 adopt --keep: exit 0
P1 typescript recorded: {'digest': 'sha256:266aa5886067fbbc1a3a39fe432fc5bbf561abc90e4b8a322215ac17df6ce012', 'policy': 'union'}
P1 union records: 17
P1 check after removal: exit 0
    kept removed json:package.json#/devDependencies/typescript
P2 bare adopt: exit 1
    missing skill:ask-matt; conflict edited folder:.agents/skills/ask-matt, answer with --force=.agents/skills/ask-matt
P2 write run --keep: exit 1
    create skill:ask-matt
    conflict edited folder:.agents/skills/ask-matt
        the skills install would put back the version skills-lock.json pins; --force=.agents/skills/ask-matt takes it
P4 bare adopt: exit 1
    missing json:package.json#/scripts/test; created, unless --keep=package.json holds its file
P4 adopt --keep incl package.json: exit 0
P4 scripts.test after: None; record: {'policy': 'kept'}
P6 setup adopt --force: exit 0
P6 bare adopt: exit 1
    adopt: 142 match, 4 differs, 3 missing; 0 to answer
    adopt: nothing was recorded, and no part needs an answer. Run update --adopt --force to create what is missing and record the manifest.
P6 adopt --force=.none: exit 0
P6 files changed: 1; manifest: recorded; gh calls: 1
```

## closing round

dist/hancrafted built from faf460a3, probes run on scratch clones of faf460a3 in /private/tmp/claude-501/s/505101373360/scratchpad/u6g-close-fix-20261215112003. P1, P4 and P6 read as in after above; P2 now uses the one answer separator.

```
P2 bare adopt: exit 1
    missing skill:ask-matt; conflict edited folder:.agents/skills/ask-matt; answer with --force=.agents/skills/ask-matt
```

L3, `update --adopt --check`, with `--force` and with `--keep=package.json`, each:

```
update: --adopt takes no --check: a bare --adopt already writes nothing, and --keep or --force make it a write run
exit=2
```
