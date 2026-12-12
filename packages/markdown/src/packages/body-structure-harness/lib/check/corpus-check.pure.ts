import type { CorpusDocument } from '../../../foundation/read-corpus.ts';
import type { ModuleCheck, ModuleFinding } from '../../../response-contract/index.ts';
import type { BodyStructureRule } from '../../section.ts';
import { documentTypeOf } from '../document/document-type.pure.ts';
import { winnerFor } from '../rules/body-rules.pure.ts';
import { bodyViolations } from './body-violations.pure.ts';
import type { BodyStructureViolation } from './violation.types.ts';

export function moduleCheckFor(
  documents: readonly CorpusDocument[],
  rules: readonly BodyStructureRule[],
): ModuleCheck<BodyStructureViolation> {
  const governed: string[] = [];
  const files: ModuleFinding<BodyStructureViolation>[] = [];

  for (const document of documents) {
    const winner = winnerFor(document.path, documentTypeOf(document.frontmatter), rules);
    if (winner === undefined) continue;

    governed.push(document.path);
    const violations = bodyViolations(winner, document.body);
    if (violations.length > 0) {
      files.push({ path: document.path, ruleId: winner.ruleId, ruleIntent: winner.intent, violations });
    }
  }

  return { governed, files };
}
