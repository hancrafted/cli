import type { Lease } from '@hancrafted/kernel';

import type { BinNeed, Requirement, Step, StepRun } from '../plan/plan.types.ts';

const UNMET_NEED: Record<BinNeed, string> = {
  'lint-staged-config': 'has no configuration',
  'typescript-input': 'found no TypeScript input to check',
  'archgate-project': 'has no .archgate/adrs folder here or above',
};

export function describeRequirement(requirement: Requirement): string {
  if ('script' in requirement) return `no "${requirement.script}" script in package.json`;
  if ('bin' in requirement && requirement.needs !== undefined) {
    return `${requirement.bin} is not installed or ${UNMET_NEED[requirement.needs]}`;
  }
  if ('bin' in requirement) return `${requirement.bin} is not installed`;
  return `${requirement.file} does not exist`;
}

function failureHint({ failureHint: hint }: Step, { output }: StepRun): string {
  if (hint === undefined) return '';
  return `${output.endsWith('\n') || output === '' ? '' : '\n'}${hint}`;
}

export function loweredMinimumNote(name: string, { loweredMinimum }: Lease): string | undefined {
  if (loweredMinimum === undefined) return undefined;
  const { asked, available } = loweredMinimum;
  return `! ${name} asks for at least ${asked} slots and runs with ${available}, because the pool has no more for it\n`;
}

export function stepReport(step: Step, run: StepRun): string {
  const took = `(${(run.milliseconds / 1000).toFixed(1)}s)`;
  const warning = run.warning === undefined ? '' : `\n${run.warning}`;
  if (run.code !== 0) return `✖ ${step.name} ${took}${warning}\n${run.output}${failureHint(step, run)}`;
  return step.showOutput
    ? `✔ ${step.name} ${took}${warning}\n${run.output}`.trimEnd()
    : `✔ ${step.name} ${took}${warning}`;
}
