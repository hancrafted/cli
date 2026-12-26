import type { Outcome } from './update-run.types.ts';

export const npmInstalls = (outcome: Outcome): string[][] =>
  outcome.foreign.filter(({ command }) => command === 'npm').map(({ args }) => [...args]);

export const skillsInstalls = (outcome: Outcome): number =>
  outcome.foreign.filter(({ args }) => args.includes('experimental_install')).length;
