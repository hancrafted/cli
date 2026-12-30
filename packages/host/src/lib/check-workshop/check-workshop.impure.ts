import { userInfo } from 'node:os';
import type { CheckReport, CheckRun, CheckWorkshop, PreparedCommit, RepositoryCommit } from '@hancrafted/kernel';
import { stopHereWhenEnding } from '../end-on-signal.impure.ts';
import { inheritsInIsolation, scriptVariables } from '../isolation/isolation-environment.pure.ts';
import { copyOrigin, openCopyOfCommit } from '../isolation/isolated-copy.impure.ts';
import { refuseOtherPlatform } from '../isolation/isolation.impure.ts';
import { checkTwice } from './check-twice.impure.ts';
import { CLOSED, NO_TIME_LEFT, reportOf } from './check-verdict.pure.ts';
import type { CheckGiven, CheckWorkshopPorts, CheckWorkshopSettings, Workbench } from './check-workshop.types.ts';
import { preparationProblem } from './preparation-problem.pure.ts';
import { refusalWitness } from './refusal-witness.impure.ts';

const BASH = '/bin/bash';

const PREPARE_KILL_GRACE_MILLISECONDS = 1000;

const DEFAULT_SETTINGS: Required<CheckWorkshopSettings> = {
  logProgram: '/usr/bin/log',
  rowProgram: process.execPath,
  runLimitMilliseconds: 2 * 60_000,
  prepareLimitMilliseconds: 10 * 60_000,
};

async function problemIn(bench: Workbench, commands: readonly string[]): Promise<string | undefined> {
  const { ports, origin, prepared, settings } = bench;
  const deadline = performance.now() + settings.prepareLimitMilliseconds;
  const variables = { ...scriptVariables(prepared.temporary, origin.searchPath), npm_config_update_notifier: 'false' };
  const environment = ports.machine.baseEnvironment(variables, (name) => !inheritsInIsolation(name));
  for (const command of commands) {
    const result = await ports.proc.run({
      command: BASH,
      args: ['-c', command],
      cwd: prepared.root,
      environment,
      output: 'capture',
      timeoutMilliseconds: Math.max(1, deadline - performance.now()),
      killGraceMilliseconds: PREPARE_KILL_GRACE_MILLISECONDS,
    });
    const problem = preparationProblem(command, result);
    if (problem !== undefined) return problem;
  }
  return undefined;
}

async function answeredBefore({ deadline, runs }: CheckGiven, work: Promise<CheckReport>): Promise<CheckReport> {
  if (deadline === Number.POSITIVE_INFINITY) return work;
  let timer: NodeJS.Timeout | undefined;
  const timeIsOver = new Promise<CheckReport>((resolve) => {
    timer = setTimeout(() => resolve(reportOf([...runs], NO_TIME_LEFT)), Math.max(0, deadline - performance.now()));
  });
  return Promise.race([work, timeIsOver]).finally(() => clearTimeout(timer));
}

function checksInTurn(answer: (given: CheckGiven) => Promise<CheckReport>) {
  let settled: Promise<unknown> = Promise.resolve();
  return {
    whenSettled: (): Promise<unknown> => settled,
    async check(script: string, milliseconds: number): Promise<CheckReport> {
      const runs: CheckRun[] = [];
      const given = { script, runs, deadline: performance.now() + milliseconds };
      const work = settled.then(() => answer(given));
      settled = work.catch(() => undefined);
      try {
        return await answeredBefore(given, work);
      } finally {
        await stopHereWhenEnding();
      }
    },
  };
}

function preparedCommit(
  bench: Workbench,
  repository: RepositoryCommit['repository'],
  problem?: string,
): PreparedCommit {
  const { origin, prepared } = bench;
  const witness = refusalWitness(bench);
  const checks = checksInTurn(async (given) =>
    problem === undefined ? checkTwice(bench, witness, given) : reportOf([], problem),
  );
  let closed: Promise<void> | undefined;
  return {
    place: { kind: 'isolated', repository, commit: origin.source.commit, preparedCopy: prepared.root },
    ...(problem === undefined ? {} : { problem }),
    async check(script, limit) {
      if (closed !== undefined) throw new Error(CLOSED);
      return checks.check(script, limit?.milliseconds ?? Number.POSITIVE_INFINITY);
    },
    close() {
      closed ??= checks.whenSettled().then(() => {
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
        markers: [],
        settings: { ...DEFAULT_SETTINGS, ...settings },
      };
      try {
        return preparedCommit(bench, place.repository, await problemIn(bench, commands));
      } catch (error) {
        await prepared.remove();
        throw error;
      } finally {
        await stopHereWhenEnding();
      }
    },
  };
}
