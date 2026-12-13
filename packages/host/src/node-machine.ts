import { cpus } from 'node:os';
import type { Machine } from '@hancrafted/kernel';
import { baseEnvironmentOf } from './base-environment.pure.ts';

export function nodeMachine(variables: Readonly<Record<string, string | undefined>> = process.env): Machine {
  return {
    variables,
    baseEnvironment: (extra = {}) => baseEnvironmentOf(variables, extra),
    cores: cpus().length,
    cpuTimes: () =>
      cpus().map(({ times }) => ({ idle: times.idle, busy: times.user + times.nice + times.sys + times.irq })),
  } satisfies Machine;
}
