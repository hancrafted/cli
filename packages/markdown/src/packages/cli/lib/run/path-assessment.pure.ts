import type { AssessResult, ModuleAssess, ModuleAssessment } from '../../../response-contract/index.ts';

export function pathAssessment(
  answers: readonly { module: string; assessment: ModuleAssess | undefined }[],
): AssessResult {
  const modules: ModuleAssessment[] = [];

  for (const answer of answers) {
    if (answer.assessment === undefined) continue;
    modules.push({ module: answer.module, ...answer.assessment });
  }

  if (modules.length === 0) return { agentAction: 'PROCEED', state: 'ungoverned' };

  return { modules };
}
