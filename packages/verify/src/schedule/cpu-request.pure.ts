import type { SlotPriority, SlotRequest } from '@hancrafted/kernel';
import type { PlanName, Step } from '../plan/plan.types.ts';

const TOOL_CPU_CEILING = 4;
const TEST_CPU_FLOOR = 2;

const PRIORITY_BY_PLAN_LABEL: Readonly<Record<string, SlotPriority>> = {
  'verify:push': 'push',
  'verify:commit': 'commit',
} satisfies Partial<Record<`verify:${PlanName}`, SlotPriority>>;

export function cpuRequestFor(step: Step, cores: number, planLabel: string): SlotRequest {
  const available = Math.max(cores - 1, 1);
  const priority = PRIORITY_BY_PLAN_LABEL[planLabel] ?? 'other';
  if (step.test === undefined) {
    return { kind: 'cpu', minimum: 1, maximum: Math.min(TOOL_CPU_CEILING, available), priority };
  }
  return { kind: 'cpu', minimum: Math.min(TEST_CPU_FLOOR, available), maximum: available, priority };
}
