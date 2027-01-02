import { chmodSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import type { Setup } from '../../../../tooling/acceptance/cases.ts';
import { hardwareVariables } from './shared-machine.ts';

const stateFolder = (project: string): string => join(project, '.git/state');
const poolFolder = (project: string): string => join(stateFolder(project), 'slots');

function makeReadOnly(folder: string): void {
  mkdirSync(folder, { recursive: true });
  chmodSync(folder, 0o555);
  onTestFinished(() => chmodSync(folder, 0o755));
}

function giveBackTheRightToWrite(project: string): void {
  const leases = join(poolFolder(project), 'leases');
  onTestFinished(() => {
    if (existsSync(leases)) chmodSync(leases, 0o755);
  });
}

function putFileInPlaceOfThePool(project: string): void {
  mkdirSync(stateFolder(project));
  writeFileSync(poolFolder(project), '');
}

const with16Cores =
  (prepareState: (project: string) => void): Setup =>
  (project) => {
    prepareState(project);
    return { ...hardwareVariables({ cores: 16 }), HANCRAFTED_STATE_DIRECTORY: stateFolder(project) };
  };

const setups: Readonly<Record<string, Setup>> = {
  'the folder of the pool is read-only': with16Cores((project) => makeReadOnly(poolFolder(project))),
  'the state folder is read-only': with16Cores((project) => makeReadOnly(stateFolder(project))),
  'a file is in place of the folder of the pool': with16Cores(putFileInPlaceOfThePool),
  '16 cores and a pool that works': with16Cores(giveBackTheRightToWrite),
};

export const support = { setups };
