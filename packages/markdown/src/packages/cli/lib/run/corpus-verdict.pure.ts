import type { Unreadable } from '../../../foundation/read-corpus.ts';
import type { CheckResult, ModuleCheck, ModuleViolations } from '../../../response-contract/index.ts';
import { settledAnswers } from './module-answers.pure.ts';
import type { CheckAnswer, ModuleAnswer } from './module-answers.types.ts';

function countIn<TViolation>(blocks: readonly ModuleViolations<TViolation>[]): number {
  return blocks.reduce((total, block) => total + block.violations.length, 0);
}

function blocksByPath<TViolation>(
  answers: readonly ModuleAnswer<ModuleCheck<TViolation>>[],
): Map<string, ModuleViolations<TViolation>[]> {
  const blocks = new Map<string, ModuleViolations<TViolation>[]>();

  for (const answer of answers) {
    for (const finding of answer.answer.files) {
      const found = blocks.get(finding.path) ?? [];
      found.push({
        module: answer.module,
        ruleId: finding.ruleId,
        ruleIntent: finding.ruleIntent,
        violations: finding.violations,
      });
      blocks.set(finding.path, found);
    }
  }

  return blocks;
}

function inCorpusOrder(corpus: readonly string[]): (left: string, right: string) => number {
  const order = new Map(corpus.map((path, index) => [path, index]));
  const last = corpus.length;
  return (left, right) => (order.get(left) ?? last) - (order.get(right) ?? last);
}

export function corpusVerdict<TViolation>(
  corpus: readonly string[],
  answers: readonly ModuleAnswer<ModuleCheck<TViolation>>[],
): CheckResult<TViolation> {
  const blocks = blocksByPath(answers);
  const governed = new Set(answers.flatMap((answer) => [...answer.answer.governed]));

  const files = [...blocks.keys()].sort(inCorpusOrder(corpus)).map((path) => ({
    path,
    modules: blocks.get(path) ?? [],
  }));

  return {
    summary: {
      governedFiles: governed.size,
      invalidFiles: files.length,
      totalViolations: files.reduce((total, file) => total + countIn(file.modules), 0),
    },
    files,
  };
}

export function checkVerdict<TViolation>(
  corpus: readonly string[],
  answers: readonly ModuleAnswer<CheckAnswer<TViolation>>[],
): { kind: 'checked'; result: CheckResult<TViolation>; governed: readonly string[] } | Unreadable {
  const settled = settledAnswers<Extract<CheckAnswer<TViolation>, { kind: 'checked' }>>(answers);
  if ('kind' in settled) return settled;

  return {
    kind: 'checked',
    governed: [...new Set(settled.flatMap(({ answer }) => [...answer.result.governed]))],
    result: corpusVerdict(
      corpus,
      settled.map(({ module, answer }) => ({ module, answer: answer.result })),
    ),
  };
}
