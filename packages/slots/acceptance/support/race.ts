import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import {
  isolatedEnvironment,
  REPOSITORY,
  temporaryFolder,
} from '../../../../tooling/suites/acceptance/support/hancrafted.ts';
import { until } from './shared-machine.ts';

const RACING_PROCESS = join(REPOSITORY, 'packages/slots/acceptance/support/racing-process.ts');

export interface Race {
  readonly processes: number;
  readonly grants: number;
}

export interface RaceOutcome {
  readonly codes: readonly (number | null)[];
  readonly events: readonly string[];
}

export async function raceForTheWholePool({ processes, grants }: Race): Promise<RaceOutcome> {
  const folder = temporaryFolder();
  const indexes = Array.from({ length: processes }, (_, index) => index);
  const codes = indexes.map((index) => {
    const child = spawn(process.execPath, [RACING_PROCESS, folder, String(index), String(grants)], {
      env: isolatedEnvironment(),
      stdio: ['ignore', 'ignore', 'inherit'],
    });
    const code = new Promise<number | null>((resolve, reject) => {
      child.once('error', reject);
      child.once('exit', resolve);
    });
    onTestFinished(async () => {
      child.kill('SIGKILL');
      await code;
    });
    return code;
  });
  await until(() => indexes.every((index) => existsSync(join(folder, `ready-${index}`))));
  writeFileSync(join(folder, 'go'), '');
  return {
    codes: await Promise.all(codes),
    events: readFileSync(join(folder, 'events'), 'utf8').trim().split('\n'),
  };
}
