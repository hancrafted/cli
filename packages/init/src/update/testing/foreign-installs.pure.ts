import type { Answer } from './update-run.types.ts';

export const npmInstalls = (outcome: Answer): string[][] =>
  outcome.foreign.filter(({ command }) => command === 'npm').map(({ args }) => [...args]);

export const skillsInstalls = (outcome: Answer): number =>
  outcome.foreign.filter(({ args }) => args.includes('experimental_install')).length;
