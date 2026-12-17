import type { Requirement, Step, StepRun } from '../plan/plan.types.ts';

export function describeRequirement(requirement: Requirement): string {
  if ('script' in requirement) return `no "${requirement.script}" script in package.json`;
  if ('bin' in requirement && requirement.config !== undefined) {
    return `${requirement.bin} is not installed or has no configuration`;
  }
  if ('bin' in requirement) return `${requirement.bin} is not installed`;
  return `${requirement.file} does not exist`;
}

function failureHint({ failureHint: hint }: Step, { output }: StepRun): string {
  if (hint === undefined) return '';
  return `${output.endsWith('\n') || output === '' ? '' : '\n'}${hint}`;
}

export function stepReport(step: Step, run: StepRun): string {
  const took = `(${(run.milliseconds / 1000).toFixed(1)}s)`;
  const warning = run.warning === undefined ? '' : `\n${run.warning}`;
  if (run.code !== 0) return `✖ ${step.name} ${took}${warning}\n${run.output}${failureHint(step, run)}`;
  return step.showOutput
    ? `✔ ${step.name} ${took}${warning}\n${run.output}`.trimEnd()
    : `✔ ${step.name} ${took}${warning}`;
}
