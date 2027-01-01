import { rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import type { Setup, Support } from '../../../../tooling/acceptance/cases.ts';
import { REPOSITORY } from '../../../../tooling/acceptance/hancrafted.ts';
import { observeRunRecords } from '../../../../tooling/acceptance/run-records.ts';
import { support as shared } from './setups.ts';
import { SET_UP, setUpProject } from './steps.ts';

const SUPPORT = join(REPOSITORY, 'packages/init/acceptance/support');

const withRecordsThatCannotEnd: Setup = (project) => {
  const variables = setUpProject(project);
  rmSync(join(project, '.hancrafted/runs'), { recursive: true, force: true });
  rmSync(join(variables.PATH, 'npm'));
  symlinkSync(join(SUPPORT, 'npm-takes-the-run-records-away.sh'), join(variables.PATH, 'npm'));
  return { ...variables, STAND_IN: join(SUPPORT, 'stand-in.sh') };
};

const setups: Readonly<Record<string, Setup>> = {
  ...shared.setups,
  [`${SET_UP}, then the input on top, and npm takes the run records away`]: withRecordsThatCannotEnd,
};

export const runRecordSupport: Support = {
  setups,
  observe: (project) => ({ ...shared.observe?.(project), ...observeRunRecords(project) }),
};
