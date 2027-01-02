import { join } from 'node:path';
import type { Setup } from '../../../../tooling/acceptance/cases.ts';
import { writeFiles } from '../../../../tooling/acceptance/hancrafted.ts';
import { support } from './setups.ts';

const withoutPoolFolder =
  (prepare: Setup): Setup =>
  (project) => {
    const state = join(project, '.git/state');
    const variables = prepare(project);
    writeFiles(state, { slots: 'a file in place of the folder of the pool\n' });
    return { ...variables, HANCRAFTED_STATE_DIRECTORY: state };
  };

const setups: Readonly<Record<string, Setup>> = Object.fromEntries(
  Object.entries(support.setups ?? {}).map(([name, prepare]) => [
    `${name}, a file is in place of the folder of the slot pool`,
    withoutPoolFolder(prepare),
  ]),
);

export const supportWithoutPool = { ...support, setups };
