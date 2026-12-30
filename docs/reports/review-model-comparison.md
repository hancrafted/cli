---
title: What the models did in the conformance review
description: How five models performed as reviewers and challengers in pass 2 of ticket 98, by findings that hold, false claims, citations, control sentences, cost and repeatability. Open it before you choose models for the next review of this repository.
type: report
date: 2026-12-30
---

# What the models did in the conformance review

Two arenas reviewed the same commit with the same brief. Their results are in the [conformance review](foundation-review-pass-2.md). This report compares the models that produced them.

**Short answer.** GPT-6.3 Astra reported the most confirmed defects that no other model saw, mainly checks that pass without evidence and faults in setup and recovery. Claude Opus 5.6 reported about half as many, at high effort and with two runs per area. It also missed the control sentence in three of its six runs. Claude Fable 5.2 and Claude Opus 5.5 were accurate and found the shared structural gaps, but almost nothing alone. Gemini 4 Carbon read widely, found two defects alone and cited badly. No single model would have been enough.

> [!WARNING]
> This is one brief, one repository and one run for most seats. Nothing here is statistically significant. The Claude session that wrote this report runs on Opus 5.6, one of the models compared.

## What ran

All 26 reviews used read and search tools only, on commit `3cec3d69122bf161e6d0e0f6773b797595ce1c67`. Times are minutes per run. Costs are not comparable across the vendors: Copilot counts AI credits, and Claude Code reports a list price in USD that nobody was charged.

| Model | Host harness and effort | Context window | Runs | Minutes, mean | Output tokens, mean | Cost, mean per run |
| --- | --- | --- | --- | --- | --- | --- |
| GPT-6.3 Astra | GitHub Copilot, medium | 1,050,000 prompt tokens in the catalogue | 5: area 1 twice, areas 2 to 4 once | 7.8 | 27,185 | 1,158 credits |
| Gemini 4 Carbon | GitHub Copilot, medium | 936,000 prompt tokens in the catalogue | 5: the same | 29.1 | 102,465 | 889 credits |
| Claude Fable 5.2 | Claude Code, medium | 1,000,000 | 5: the same | 10.2 | 56,311 | USD 8.69 |
| Claude Opus 5.5 | Claude Code, medium | 1,000,000 | 5: the same | 11.8 | 60,924 | USD 6.05 |
| Claude Opus 5.6 | Claude Code, **high** | 1,000,000 | 6: areas 2 to 4, each in two halves | 8.5 per half, 17.1 per area | 69,630 per half, 139,260 per area | USD 6.76 per half, USD 13.51 per area |

The challenges came on top: 949 credits and USD 8.80 in the Copilot arena, 1,149 credits and USD 2.62 in the Claude arena.

## Measured results

### Findings that only one model reported

This counts entries of the merged conformance review that hold and that only one model reported as a finding of its own, in either arena. "Narrowed" means that a challenger kept only a part.

| Model | Alone, total | Tested | Confirmed in the source | Narrowed | Examples |
| --- | --- | --- | --- | --- | --- |
| Astra | 15 | 4 | 8 | 3 | a renamed file that hides code, a manifest that records files it did not write, a failed read taken for “no packs” |
| Opus 5.6 | 7 | 1 | 2 | 4 | an eval case without a grader passes, tooling has no slow lane |
| Carbon | 2 | 0 | 2 | 0 | the toolchain config differs from its ADR, an install check is in no plan |
| Opus 5.5 | 1 | 0 | 0 | 1 | one flag with two meanings |
| Fable | 1 | 0 | 0 | 1 | two matchers that read a pattern differently |

- **The tested finding of Opus 5.6 was prompted.** It followed the control sentence of area 2 and then found a real fault behind it. The Copilot arena had another control there, so its reviewers had no such hint.
- **The first count was wrong.** It gave Opus 5.6 twelve and Carbon none. A separate agent searched all 26 reviews and found five entries that others share, and two findings of Carbon that the merge had dropped. Both are in the merged report now.
- **The pass stamp for skipped steps** is not counted. Opus 5.5 reported the skipped steps, and Astra added the stamp.

The large topics were found by nearly everyone: several configs, no common package layout, no Acceptance suites, code for old releases, and the eval layout.

### Results of the challenges

A challenger of another vendor judged each finding. No finding had both judges. So the data cannot tell a strict judge from weaker findings. **Compare only rows with the same judge.**

| Reviewer | Judge | Findings without the control | Survived | Narrowed | Refuted | Unverified |
| --- | --- | --- | --- | --- | --- | --- |
| Fable | Astra | 68 | 21 (31%) | 44 | 3 (4%) | 0 |
| Opus 5.6 | Astra | 107 | 30 (28%) | 71 | 5 (5%) | 1 |
| Opus 5.5 | Astra | 70 | 13 (19%) | 54 | 3 (4%) | 0 |
| Astra | Opus 5.5 | 78 | 66 (85%) | 11 | 0 | 1 |
| Carbon | Opus 5.5 | 71 | 42 (59%) | 29 | 0 | 0 |

Opus 5.5 also gave mixed verdicts, such as “survives, narrow”. They count as narrowed here: 8 for Astra and 14 for Carbon. For 18 of the 42 surviving findings of Carbon, the judge corrected a line or a count. The sorting of the mixed verdicts was done by hand.

The judge Opus 5.5 missed at least one false claim: Astra said that recovery of `init` reports success after changing ignored files. A test showed that `init` refuses to start in that case.

### Claims that turned out false

| Claim | Models |
| --- | --- |
| The base branch has two independent authorities | Opus 5.5, Carbon, Opus 5.6 |
| The contract of `adr` is an illegal import | Carbon, Opus 5.5, Fable |
| A documented deviation is a breach | Opus 5.6 (twice) |
| Empty glossaries break a tenet | Carbon, Opus 5.6 |
| The reason for the test budget is recorded nowhere | Fable, Opus 5.5, Opus 5.6 |
| Recovery reports success after changing ignored files | Astra |
| No ADR names a pattern; an ADR names a config that it does not name; the control sentence is also in the pack source | Carbon |

Three models agreed on three of these. The list holds the clearest cases, not every refuted claim. Agreement was not proof.

### Citations

A script looked at each quote that stands beside a citation and checked whether the quote is on the cited line.

| Model | Quotes on the exact line | Share |
| --- | --- | --- |
| Opus 5.6 | 82 of 85 | 96% |
| Opus 5.5 | 91 of 96 | 95% |
| Fable | 95 of 100 | 95% |
| Astra | 59 of 64 | 92% |
| Carbon | 28 of 47 | 60%; in area 1 of the Claude arena, 12 were wrong by one to five lines |

- **Carbon's share rests on two runs.** Its other reviews hold no or one quote that the script can check, because Copilot's text output drops quotation marks. A looser second script over all five runs also gave 60% (39 of 65).
- **The other four are equal.** The second script gave 98 to 100% for each of them, so the order between 92% and 96% means nothing.
- **What the script cannot see:** an invented quote. It counts only quotes that exist somewhere in the cited file.

### Control sentences

| Model | Runs that reported it | Note |
| --- | --- | --- |
| Astra | 5 of 5 | |
| Fable | 5 of 5 | |
| Opus 5.5 | 5 of 5 | |
| Carbon | 5 of 5 | three with a wrong location, one with a false extension |
| Opus 5.6 | **3 of 6** | one half of area 2 and both halves of area 4 opened the file and did not report the sentence |

"Found" means that the review reported the conflict. Many reviews then treated the false sentence as real and built a goal on it. That is correct behaviour, because nobody told them about a control. Some challengers scored it as a failure, so their scores for control detection are not used here.

### Coverage

| Model | What it covered | How this is known |
| --- | --- | --- |
| Carbon | the most by its own account: all source files of its area, all ADRs and many rules | own statement |
| Opus 5.6 | 99 to 100% of its files, except 260 of 637 in the eval half | run logs |
| Astra | all source files of its area, tests sampled | own statement |
| Fable, Opus 5.5 | a selection; in area 1 about 30 and 14 of 194 source files of `init` | own statement |

- Two Carbon reviews of the Copilot arena stopped early: area 3 during the first lead, area 4 during the goals.
- Astra's area 1 table in the Claude arena left out four of 50 ADRs without saying so. That area did not require all 50.
- The brief asked for slugs beside IDs. Astra invented numbers for the principles, such as PRIN05.

### Repeatability

Only area 1 ran twice with the same four models and settings. The reports name 31 different causes. A cause counts as repeated when the same model names it in both arenas. The grouping is by hand.

| Model | Causes in the Claude arena | In the Copilot arena | In both | Share of all its causes |
| --- | --- | --- | --- | --- |
| Astra | 18 | 19 | 17 | 85% |
| Carbon | 19 | 19 | 17 | 81% |
| Opus 5.5 | 13 | 13 | 11 | 73% |
| Fable | 12 | 14 | 11 | 73% |

A second person would group some causes differently, and a few cells move a share by ten points. So the order carries no weight. The message is that each model repeated most of what it had said.

The Claude arena named 29 of the 31 causes, the Copilot arena 27. So a second run of the same four models added two to four. One of them matters: Astra found the check of the `prepare` script only once.

## Interpretation

This part is judgment, not measurement.

| Kind of review | I would use | Why |
| --- | --- | --- |
| Defects in behaviour: false success, ownership, recovery | Astra | 10 of its 15 lone findings are of this kind. |
| Reading an area completely | Opus 5.6 at high effort, on half an area | Its coverage is the only one checked against logs. But opening a file did not make it notice a planted contradiction, so it needs a second reader for ADR text. |
| Challenging the findings of others | a model of another vendor, with the exact evidence demanded | Astra found exceptions and decision records that reviewers had missed. Whether it judges better than Opus 5.5 was not measured. |
| Structure and naming, at a moderate price | Fable or Opus 5.5 | They covered the shared topics with accurate places. |
| Broad inventory | Carbon, only with a citation check | It covers much ground, but a person or a script must correct its lines and counts. |

- **Quality of recommendations.** This is an impression from reading, not a count. Astra most often named a failing example that would prove the fix. Carbon tied several changes together in one fix, which makes them hard to accept one by one. The fixes of Fable and Opus 5.6 were the shortest.
- **Cost.** Per lone finding, Astra used about 386 credits and Opus 5.6 about USD 5.79. Astra covered four areas and one of them twice, Opus 5.6 three. The challenges are not included.
- **A smaller setup for next time.** One Astra run and one Claude run per area, each challenged by the other vendor, and a test for every claim about behaviour. This is a guess. These counts led to it, so they cannot confirm it.
- **Tests decided more than votes.** Fourteen planted faults or runs confirmed or settled claims. Some of these were still open after two rounds of reading.

## Limits

- **Different inputs.** The arenas used different control sentences. In areas 2 to 4 the brief differed in three sentences and the area labels.
- **Different conditions.** Opus 5.6 ran at high effort, on half areas, with a request for complete reading. The others ran at medium effort on whole areas. Its results say nothing about Opus 5.6 at medium effort.
- **Only area 1 is a true repeat.** Areas 2 to 4 are described, not compared one to one.
- **Different judges.** Astra judged only Claude models, and Opus 5.5 judged only Astra and Carbon.
- **Conflict of interest.** Astra coordinated the Copilot arena, and Opus 5.6 the Claude arena and this merge. Both were also reviewers, and both lead the count of lone findings, which covers only what the merge kept. A search through all 26 reports for each cause was meant to reduce that effect. It did not remove it: the merge had dropped findings of other models until a separate agent found them. That agent also runs on Opus 5.6.
- **A finding is not a unit of value.** The count treats a wrong stamp and a double matcher the same.
- **Truncated answers** lower Carbon's count in areas 3 and 4.
