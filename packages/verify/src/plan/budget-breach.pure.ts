import type { BudgetBreach } from './plan.types.ts';

export function budgetBreachFails(breach: BudgetBreach, continuousIntegration: boolean): boolean {
  return breach === 'fail' || continuousIntegration;
}
