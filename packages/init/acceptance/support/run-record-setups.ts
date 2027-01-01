import { chmodSync, existsSync, rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import type { Setup, Support } from '../../../../tooling/acceptance/cases.ts';
import { REPOSITORY } from '../../../../tooling/acceptance/hancrafted.ts';
import { observeRunRecords } from '../../../../tooling/acceptance/run-records.ts';
import { support as shared } from './setups.ts';
import { SET_UP, setUpProject } from './steps.ts';

const RUN_RECORDS = '.hancrafted/runs';
const NPM = 'packages/init/acceptance/support/npm-makes-run-records-read-only.sh';

const withRecordsThatCannotEnd: Setup = (project) => {
  const variables = setUpProject(project);
  rmSync(join(project, RUN_RECORDS), { recursive: true, force: true });
  rmSync(join(variables.PATH, 'npm'));
  symlinkSync(join(REPOSITORY, NPM), join(variables.PATH, 'npm'));
  onTestFinished(() => {
    if (existsSync(join(project, RUN_RECORDS))) chmodSync(join(project, RUN_RECORDS), 0o755);
  });
  return { ...variables, STAND_IN: join(REPOSITORY, 'packages/init/acceptance/support/stand-in.sh') };
};

const setups: Readonly<Record<string, Setup>> = {
  ...shared.setups,
  [`${SET_UP}, then the input on top, and npm makes the run records read-only`]: withRecordsThatCannotEnd,
};

export const runRecordSupport: Support = {
  setups,
  observe: (project) => ({ ...shared.observe?.(project), ...observeRunRecords(project) }),
};
