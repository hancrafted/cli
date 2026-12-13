import type { BudgetBreach } from './plan.types.ts';

export function budgetBreachFails(
  breach: BudgetBreach,
  variables: Readonly<Record<string, string | undefined>>,
): boolean {
  const continuousIntegration = (variables['CI'] ?? '') !== '';
  return breach === 'fail' || continuousIntegration;
}
