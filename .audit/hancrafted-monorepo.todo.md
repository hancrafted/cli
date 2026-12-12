# hancrafted monorepo — todo

- [x] Read Principles section of poteto-mode
- [x] Phase A: Frame — surveys done (ts-ai-harness 9.1k LOC src, skills eval harness, markdown-harness Core/Module)
  - spike VERIFIED: `bun build --compile` of markdown-harness cli.ts runs `check` on its own repo (36 governed, 0 violations, exit 0); `with {type:"file"}` assets read from /$bunfs with source dir removed. Bare positional asset args did NOT embed.
- [ ] Phase A checkpoint: present framing + open decisions to user  ← waiting
- [ ] Phase B: Design workflow (units, sequencing, architect for verify slot pool)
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

## Draft units (riskiest unknown first after scaffold)
U0 scaffold+binary smoke · U1 markdown lift (parity gate) · U2 verify + machine slot pool (architect/arena) · U3 init + embedded assets (execPath fix) · U4 adr (archgate) · U5 eval · U6 dogfood switch · U7 release/install
