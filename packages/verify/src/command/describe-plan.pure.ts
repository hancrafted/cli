import type { Plan } from '../plan/plan.types.ts';

export function describePlan(plan: Plan, notes: readonly string[]): string[] {
  const phases = plan.phases.map(
    (phase, index) => `  phase ${index + 1}: ${phase.map((step) => step.name).join(', ')}`,
  );
  return [...notes, `${plan.label}${plan.preflight ? ' (with preflight)' : ''}`, ...phases];
}
