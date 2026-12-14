# hancrafted monorepo — todo

- [x] Read Principles section of poteto-mode
- [x] Phase A: Frame — surveys done (ts-ai-harness 9.1k LOC src, skills eval harness, markdown-harness Core/Module)
  - spike VERIFIED: `bun build --compile` of markdown-harness cli.ts runs `check` on its own repo (36 governed, 0 violations, exit 0); `with {type:"file"}` assets read from /$bunfs with source dir removed. Bare positional asset args did NOT embed.
- [x] Phase A checkpoint: user chose history import, ts-ai-harness toolchain, deprecate+archive, eval harness only
- [x] Phase B: Design workflow (units below)
- [ ] Phase C: Run the loop
- [ ] Phase D: Audit trail (.audit/hancrafted-monorepo.tsv)
- [ ] Phase E: Verify against predicate, hand back

## Done predicate (draft)
On a clean darwin-arm64 machine with only the `hancrafted` binary + git + node:
1. `hancrafted markdown check` output is byte-identical to `mh check` on all 3 source repos.
2. `hancrafted init --yes` into an empty dir yields the same tree as `typescript-ai-harness --yes` (render report diff empty).
3. `hancrafted eval refine` passes the same cases as `npm run evals refine` in skills.
4. `hancrafted verify` passes in this repo, and K concurrent `verify` runs across repos keep machine load ≤ budget (measured, not asserted).
5. This repo's hooks/CI call the binary it builds (dogfood).

## Units (Phase C), each ends in its gate
- [x] U-1 subtraction audit (init, markdown, eval) + slot premise spike (measured) → docs/architecture/subtraction-audit.md, sketch revised, diff shown to operator before U1
- [x] U0 history import + `hancrafted markdown` binary — gate: parity 12/12, planted red (c343e8b)
- NEXT: U3 (init split, adr packs sync, HMOD packageGlob rewrite enabling rule 6, generated CI runner decision, ARCH-004, HCODE-006). U2 done at the commit after aa5d48e: verify on ports, optional slot pool (default off), hooks verify immutable snapshots, pass stamp; gate green, real pre-push 38 s, stamp hit 0.27 s. Carry into U3: init vitest template multiplies timeouts by HANCRAFTED_TIMEOUT_SCALE; generated pre-commit calls `verify commit --from-hook`; plan name `all`. Open: K=16 pool on/off run (operator: after the rest); U4 debt nested exclusive resources via HANCRAFTED_LEASE; Windows CI before U7 (pool off on win32, junction links for .bin untested); interrupt port for SIGTERM step cleanup; lint-staged under commit -a sees the wrong index; skills contrast-check race issue unfiled (needs operator OK).
- [x] U1 root toolchain
  - [x] U1a spike sketch §8 items 1-3 (fallow workspace specifiers + calls.forbidden + requireAllFiles; tsgo -b composite+noEmit, file imports; oxlint per-glob restricted imports/globals) in scratch
  - [x] U1b root toolchain + kernel (Command/Io/brands only; Ports land with their first consumer in U2) + host (nodeIo) + cli on the Command contract + markdown createMarkdownCommand; per-package configs deleted; gate: typecheck/lint/test/fallow/knip green, parity 12/12
  - [x] U1c markdown audit cuts (conformance -> one data-driven vitest file, runHostEntry, assessment, node-support, re-export facades, docs to history, skill scripts, assess --hook); gate: tests green, parity 12/12
  - [x] U1d comment codemod (no exemption); gate: HCODE-003 rule green on markdown, parity 12/12
  - [x] U1e planted violations for every rule applicable in U1 turn red
  - [x] (original line) U1 root toolchain (TS7, oxlint, oxfmt, fallow zones, vitest, knip); markdown package ported off eslint/prettier/depcruise; rename to @hancrafted/markdown — gate: markdown conformance + unit tests green, parity still 12/12
- [x] U2a kernel Ports (Fs/Proc/Clock/Machine) + SlotPool types + host nodePorts/memoryPorts with one shared contract suite; verify package ported from ts-ai-harness src/verify+src/mutation on ports, no lock; cli wires unboundedPool; root `gate` script becomes `hancrafted verify` — gate: verify runs this repo's gate green, rules 9/10/22-off-half planted red
  - [x] U2b slots package (decide/reclaim pure, lease store impure) behind HANCRAFTED_SLOTS/harness.config slots; only cli imports it (rule 21) — skip arena: sketch §2 already fixes the design; architect check only — gate: rule 11 slow test, rule 21/22 planted red; landed 8e762bd..57c97b5 (slow lane: npx vitest run --config vitest.slow.config.ts), 18 more planted reds RED in .audit/u2-planted-reds.tsv, deviations in .audit/hancrafted-monorepo.tsv
  - [x] U2c measurement: K concurrent verifies across repos, pool on vs off, sampled load (benchmark-checklist)
  - [x] U2e/U2f/U2g fixes: timeout override removed (HANCRAFTED_TIMEOUT_SCALE), budget warns locally, hooks installed, push priority, mutex token + serialised breakers, review findings 1-9 and re-review 1-10 closed; hooks verify immutable snapshots
  - [x] U2d classify the 6 flaky tests from slot-premise-spike.md (timeouts/wall-clock vs contention)
- [x] U2 verify: merge ts-ai-harness verify + skills verify; machine-wide CPU slot pool replacing the per-repo test lock (architect + arena) — gate: K concurrent verifies across repos, sampled load ≤ budget vs baseline without pool
- [x] U3a kernel Assets port + host tree/embedded adapters + gen-embedded; packages/adr (packs moved from init core-bundle, packs list/sync/check); repo .archgate via adr sync; ARCH-004; binary smoke — gate: rules 12, 20, 23 planted red; landed 8ec0a44..1bc3097, 57 planted reds RED (.audit/u3-planted-reds.tsv), deviations in .audit/hancrafted-monorepo.tsv; U3b/U3c carry: init's bundle.ts, manifest.ts, archgate integration and ci.yml bundle job still point at the moved core-bundle
  - [x] U3b HMOD-001/002/004/006, HTEST-003, HCODE-004 rewrites in packs (packageGlob); rule 6 enabled — gate: rule 6 planted red; landed ea8a574
  - [x] U3c init split onto ports (integrations, plan, apply, clack shell, render); carry-overs (timeout-scale vitest template, pre-commit --from-hook, plan all, binary version pin) — gate: render-report parity vs typescript-ai-harness --yes; landed 722deb4 (merge)
  - [x] U3e layout and scope cleanup: kernel/host/cli classified files into src/lib (remove the HMOD-001/002/003 exemptions); widen sourceGlobs to pack rule sources, synced .archgate/adrs/*.ts and root configs (rules.d.ts vendored, out); strip pack comments with the U1 codemod and adr sync; apply the ADR scope audit (scratchpad u3e-adr-scope-audit.md) — gate: a comment planted in a pack rule file turns red, every exemption removed or bounded; landed 943124a..193e650 (every plan but commit runs every ADR, 32 planted reds RED in .audit/u3-planted-reds.tsv, one exemption left: HMOD-001 markdown, removed by U3f), decisions in .audit/hancrafted-monorepo.tsv
  - [x] U3f markdown src root files into a Package (removes the HMOD-001 markdown exemption) — gate: a new .ts at packages/markdown/src root turns HMOD-001 red, adrExemptions empty; landed e8e9769..476703e (the three files joined the markdown cli Package, 16 planted reds RED in .audit/u3-planted-reds.tsv, markdown 1109 tests before and after, no exemption left), decisions in .audit/hancrafted-monorepo.tsv
  - [x] U3d HCODE-006 repo-only; .fallowrc generated from zoneGlobs (rule 5); generated CI runner decision applied — gate: HCODE-006 leaking into a pack, a hand edit of .fallowrc.json, a zone changed without regenerating and an exemption without a unit turn red; landed 60d42f8..dbf5f4f (HCODE-006 is a repo-only ADR whose one rule keys adrExemptions to an open unit through adrExemptionUnits; scripts/gen-fallowrc.ts generates .fallowrc.json from zoneGlobs as the gen-fallowrc step; the CI decision was already applied in U3c; 57 planted reds RED in .audit/u3-planted-reds.tsv), decisions in .audit/hancrafted-monorepo.tsv
  - [x] U3g golden path and correctness fixes from .audit/u3-quality-findings.md Tier 1-3 — gate: the fresh-repo drive (init --yes, commit, push to a bare remote) passes with no workaround; each T-id has a planted red; landed 999c82b..5b5756f (verify, init, adr workers merged at 28ba7e2; hancrafted/skills drive fix 95ee16e and pin bump fefdec7; review fixes merged at 5b5756f; review approve-with-fixes closed, C1 and P repros clean)
  - [x] U3h slot pool fixes, Tier 4 (before the K=16 on/off run); landed b22e5d3..5681522 (review approve-with-fixes closed; 26 planted reds RED; probe incl. cross-process PASS; machine sleep >60 s documented as ARCH-005 Risk 6; break-lock crash race moved to U3i)
  - [x] U3i structure, Tier 6, and friction, Tier 5; landed f6cc79e..c7bb6e9 (cli, verify, init, adr, slots workers; review approve-with-fixes closed by the fix round 83d9665..22841e7; operator decisions f0ba1ed: HADR-003 split into HADR-003 + HADR-006 (abaee12), HCODE-003 rules-file 600-line override recorded in HADR-004 §6, heartbeat errors ignored (98a23c6); slots generation mutex replaces the break lock; every .audit planted-red script repaired, 641 RED, 15 retired, gaps closed at c7bb6e9)
- [x] U3 init: split packages/init; assets embedded via file imports; fix process.execPath spawn of fallow — gate: `hancrafted init --yes` tree == `typescript-ai-harness --yes` render report
- [ ] U4 adr: ADR packs + archgate wrapper — gate: `hancrafted adr check` == `archgate check` on 3 repos
  - carry from the U3i drive (scratchpad/u3i-e2e/report.md): readable archgate output in hook refusals and `adr check` (friction 1), pack selection visible in help and docs (friction 2), a planted-red script reports a missing target as its own result, never STAYED-GREEN
- [ ] U5 eval: strip packages/eval to evals/harness; `hancrafted eval <skill> --repo` — gate: refine suite same pass set as `npm run evals refine`
- [ ] U6 dogfood: this repo hooks + CI call dist/hancrafted
- [ ] U7 release: darwin-arm64 binary on GitHub release + install script; deprecate npm packages, archive repos (irreversible, pause first)
