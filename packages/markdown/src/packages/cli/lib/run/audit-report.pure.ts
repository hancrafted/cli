import type { Unreadable } from '../../../foundation/read-corpus.ts';
import type { AuditResult, ModuleAudit } from '../../../response-contract/index.ts';
import { settledAnswers } from './module-answers.pure.ts';
import type { AuditAnswer, ModuleAnswer } from './module-answers.types.ts';

export function auditReport(answers: readonly ModuleAnswer<ModuleAudit>[]): AuditResult {
  return {
    modules: answers.map((answer) => ({ module: answer.module, rules: answer.answer.rules })),
  };
}

export function auditVerdict(
  answers: readonly ModuleAnswer<AuditAnswer>[],
): { kind: 'audited'; result: AuditResult } | Unreadable {
  const settled = settledAnswers<ModuleAudit>(answers);
  if ('kind' in settled) return settled;
  return { kind: 'audited', result: auditReport(settled) };
}
