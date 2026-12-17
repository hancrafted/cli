# U6j EVL draft review

The [four approved ADRs](../../packages/adr/packs/adrs/) use [B](b.md) for the decision structure and [A](a.md) for the execution details. The two Copilot runs proposed replacement Decision sections, not competing implementations. GPT wrote A. Gemini wrote B. A separate Gemini session judged both. Claude did not run in the arena.

Scores are editorial judgments. A 2 means usable as written, a 1 needs a revision and a 0 misses the requirement.

| Criterion | A | B | Cross-judge A | Cross-judge B | Reason for the editor's score |
| --- | --- | --- | --- | --- | --- |
| Static parity | 2 | 1 | 2 | 2 | B changes the zero-weight ban and drops the explicit nonblank reason. |
| Offline evidence | 2 | 2 | 2 | 2 | Both bind case IDs to fixtures and require an independent rubric target. |
| Portability | 1 | 2 | 1 | 2 | B describes derived checks without requiring a particular skill's concepts. |
| Enforceability | 1 | 2 | 1 | 2 | B names claim kinds and requires distinct proof files. |
| Clarity | 1 | 2 | 1 | 2 | B separates the rejected alternatives from the requirements. |

Both reviewers picked B. The drafts keep A's assertion config, round metadata, fixtureless cases and rejection of unknown checks and missing inputs. The existing proof runner owns proof integrity and verdicts. Moving that logic into a second static implementation would duplicate `proof.pure.ts`. The drafts keep the existing zero-weight check rather than require every assertion to specify a positive weight. The two `echo` cases omit weight.

The six first-party links in the drafts support different choices. Warp reports checking which tasks a runner could execute. Google distinguishes actions from final output. IBM describes positive and negative tool-use cases. Arize separates expected values from observed outputs. Anthropic and OpenAI recommend human calibration of automated grading. None prescribes these folder names, IDs or JSON fields. Those are local decisions.

The pack's HADR-001 and HADR-003 rules accepted all four drafts through `fakeRuleContext`. Removing `## Context` in memory produced `HADR-003 [adr-required-sections]`. The nine rule keys each have two markers. Local references resolve. This checks draft text, not companion rules or adopter delivery.

The operator approved the four texts after EVL-004 section 2 added independent verdicts and boundary cases. The `init` example needs examples and proof rounds to meet EVL-002 and EVL-004. Frozen init records stay unchanged.
