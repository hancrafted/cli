---
type: record
workflow: harness-deepening-session
date: 2026-12-13
fortify: pending
---

# harness-deepening-session

## publish-blocked-by-edge-missing

- **Evidence:** gh issue create --blocked-by 218,219 set no edge on #220 (Epic #216); the gh api check after publish caught it and gh issue edit --add-blocked-by fixed it (.scratch/refine/2026-12-13-harness-deepening/decisions.md)

## spec-facts-untagged-or-missourced

- **Evidence:** spec.md said process.env is read in six modules citing explore.facts.md F6, which lists four; review R4 (.scratch/refine/2026-12-13-harness-deepening/review.md)

## proof-recommended-without-run-cost

- **Evidence:** Explore Q12 recommended a refine regrade diff as proof; it needs a live baseline and re-runs the live judge, which the Refiner excluded in Q16; review R1 (.scratch/refine/2026-12-13-harness-deepening/review.md)

## story-order-before-file-ownership

- **Evidence:** Explore Q5 made Stories 1 and 3 parallel; both change evals/harness/promptfoo/provider.ts, so Spec Q14 reversed it (.scratch/refine/2026-12-13-harness-deepening/decisions.md)
