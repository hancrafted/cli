import type { SlotRequest } from '@hancrafted/kernel';
import type { Step } from '../plan/plan.types.ts';

const TOOL_CPU_CEILING = 4;
const TEST_CPU_FLOOR = 2;

export function cpuRequestFor(step: Step, cores: number): SlotRequest {
  const available = Math.max(cores - 1, 1);
  if (step.test === undefined) return { kind: 'cpu', minimum: 1, maximum: Math.min(TOOL_CPU_CEILING, available) };
  return { kind: 'cpu', minimum: Math.min(TEST_CPU_FLOOR, available), maximum: available };
}
