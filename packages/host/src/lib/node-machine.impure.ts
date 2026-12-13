import { cpus, homedir } from 'node:os';
import type { Machine } from '@hancrafted/kernel';
import { baseEnvironmentOf } from './base-environment.pure.ts';
import { continuousIntegrationOf } from './continuous-integration.pure.ts';
import { stateDirectoryOf } from './state-directory.pure.ts';

export function nodeMachine(
  variables: Readonly<Record<string, string | undefined>> = process.env,
  platform: string = process.platform,
  home: string = homedir(),
): Machine {
  return {
    variables,
    baseEnvironment: (extra = {}) => baseEnvironmentOf(variables, extra),
    continuousIntegration: continuousIntegrationOf(variables),
    interactive: process.stdin.isTTY === true && process.stdout.isTTY === true,
    onInterrupt(handler) {
      const signals = ['SIGINT', 'SIGTERM'] as const;
      for (const signal of signals) process.on(signal, handler);
      return () => {
        for (const signal of signals) process.off(signal, handler);
      };
    },
    cores: cpus().length,
    platform,
    stateDirectory: stateDirectoryOf({ platform, home, variables }),
    cpuTimes: () =>
      cpus().map(({ times }) => ({ idle: times.idle, busy: times.user + times.nice + times.sys + times.irq })),
  } satisfies Machine;
}
