import type { IntegrationId, PlanInput } from './plan.types.ts';

export const has = ({ answers }: Pick<PlanInput, 'answers'>, id: IntegrationId): boolean =>
  answers.integrations.includes(id);
