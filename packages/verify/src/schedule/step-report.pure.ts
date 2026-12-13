import type { Requirement, Step, StepRun } from '../plan/plan.types.ts';

export function describeRequirement(requirement: Requirement): string {
  if ('script' in requirement) return `no "${requirement.script}" script in package.json`;
  if ('bin' in requirement) return `${requirement.bin} is not installed`;
  return `${requirement.file} does not exist`;
}

export function stepReport(step: Step, run: StepRun): string {
  const took = `(${(run.milliseconds / 1000).toFixed(1)}s)`;
  if (run.code !== 0) return `✖ ${step.name} ${took}\n${run.output}`;
  return step.showOutput ? `✔ ${step.name} ${took}\n${run.output}`.trimEnd() : `✔ ${step.name} ${took}`;
}
