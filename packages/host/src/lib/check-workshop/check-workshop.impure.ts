import { userInfo } from 'node:os';
import type { CheckReport, CheckWorkshop, PreparedCommit, RepositoryCommit } from '@hancrafted/kernel';
import { inheritsInIsolation, scriptVariables } from '../isolation/isolation-environment.pure.ts';
import { copyOrigin, openCopyOfCommit } from '../isolation/isolated-copy.impure.ts';
import { refuseOtherPlatform } from '../isolation/isolation.impure.ts';
import { checkTwice } from './check-twice.impure.ts';
import { reportOf } from './check-verdict.pure.ts';
import type { CheckWorkshopPorts, CheckWorkshopSettings, Workbench } from './check-workshop.types.ts';
import { preparationProblem } from './preparation-problem.pure.ts';
import { refusalWitness } from './refusal-witness.impure.ts';

const BASH = '/bin/bash';

const DEFAULT_SETTINGS: Required<CheckWorkshopSettings> = {
  logProgram: '/usr/bin/log',
  rowProgram: process.execPath,
  runLimitMilliseconds: 2 * 60_000,
  prepareLimitMilliseconds: 10 * 60_000,
};

async function problemIn(bench: Workbench, commands: readonly string[]): Promise<string | undefined> {
  const { ports, origin, prepared, settings } = bench;
  const deadline = ports.clock.now() + settings.prepareLimitMilliseconds;
  const variables = { ...scriptVariables(prepared.temporary, origin.searchPath), npm_config_update_notifier: 'false' };
  const environment = ports.machine.baseEnvironment(variables, (name) => !inheritsInIsolation(name));
  for (const command of commands) {
    const result = await ports.proc.run({
      command: BASH,
      args: ['-c', command],
      cwd: prepared.root,
      environment,
      output: 'capture',
      timeoutMilliseconds: Math.max(1, deadline - ports.clock.now()),
    });
    const problem = preparationProblem(command, result);
    if (problem !== undefined) return problem;
  }
  return undefined;
}

function preparedCommit(
  bench: Workbench,
  repository: RepositoryCommit['repository'],
  problem?: string,
): PreparedCommit {
  const { origin, prepared } = bench;
  const witness = refusalWitness(bench);
  let settled: Promise<unknown> = Promise.resolve();
  let closed: Promise<void> | undefined;
  const check = async (script: string): Promise<CheckReport> =>
    problem === undefined ? checkTwice(bench, witness, script) : reportOf([], problem);
  return {
    place: { kind: 'isolated', repository, commit: origin.source.commit, preparedCopy: prepared.root },
    ...(problem === undefined ? {} : { problem }),
    check(script) {
      const report = settled.then(() => check(script));
      settled = report.catch(() => undefined);
      return report;
    },
    close() {
      closed ??= settled.then(() => {
        witness.close();
        return prepared.remove();
      });
      return closed;
    },
  };
}

export function hostCheckWorkshop(ports: CheckWorkshopPorts, settings: CheckWorkshopSettings = {}): CheckWorkshop {
  return {
    async prepare(place, commands) {
      refuseOtherPlatform(ports, 'run a check');
      const origin = await copyOrigin(ports, place);
      const prepared = await openCopyOfCommit(ports, origin.source);
      const bench = {
        ports,
        origin,
        accountHome: userInfo().homedir,
        prepared,
        settings: { ...DEFAULT_SETTINGS, ...settings },
      };
      try {
        return preparedCommit(bench, place.repository, await problemIn(bench, commands));
      } catch (error) {
        await prepared.remove();
        throw error;
      }
    },
  };
}
