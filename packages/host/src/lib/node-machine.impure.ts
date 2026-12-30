import { randomUUID } from 'node:crypto';
import { createServer } from 'node:net';
import { cpus, homedir, hostname, userInfo } from 'node:os';
import type { InterruptSignal, Machine, MachineNames } from '@hancrafted/kernel';
import { baseEnvironmentOf } from './base-environment.pure.ts';
import { continuousIntegrationOf } from './continuous-integration.pure.ts';
import { configDirectoryOf, dataDirectoryOf, stateDirectoryOf } from './state-directory.pure.ts';

const INTERRUPT_SIGNALS: readonly InterruptSignal[] = ['SIGINT', 'SIGTERM'];

const LOOPBACK = '127.0.0.1';

function freeLoopbackPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, LOOPBACK, () => {
      const address = server.address();
      const port = typeof address === 'object' && address !== null ? address.port : undefined;
      server.close((error) => {
        if (error !== undefined || port === undefined) reject(error ?? new Error('no port was bound'));
        else resolve(port);
      });
    });
  });
}

function namesOf(home: string, { USER = '' }: Readonly<Record<string, string | undefined>>): MachineNames {
  try {
    const account = userInfo();
    return { homes: [...new Set([home, account.homedir])], host: hostname(), user: account.username };
  } catch {
    return { homes: [home], host: hostname(), user: USER };
  }
}

export function nodeMachine(
  variables: Readonly<Record<string, string | undefined>> = process.env,
  platform: string = process.platform,
  home: string = homedir(),
): Machine {
  return {
    variables,
    baseEnvironment: (extra = {}, omit) => baseEnvironmentOf(variables, extra, omit),
    randomId: () => randomUUID(),
    freeLoopbackPort,
    continuousIntegration: continuousIntegrationOf(variables),
    interactive: process.stdin.isTTY === true && process.stdout.isTTY === true,
    onInterrupt(handler) {
      const listeners = INTERRUPT_SIGNALS.map((signal) => [signal, () => handler(signal)] as const);
      for (const [signal, listener] of listeners) process.on(signal, listener);
      return () => {
        for (const [signal, listener] of listeners) process.off(signal, listener);
      };
    },
    cores: cpus().length,
    platform,
    stateDirectory: stateDirectoryOf({ platform, home, variables }),
    dataDirectory: dataDirectoryOf({ platform, home, variables }),
    configDirectory: configDirectoryOf({ platform, home, variables }),
    names: () => namesOf(home, variables),
    cpuTimes: () =>
      cpus().map(({ times }) => ({ idle: times.idle, busy: times.user + times.nice + times.sys + times.irq })),
  } satisfies Machine;
}
