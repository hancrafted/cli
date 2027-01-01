import { cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Setup } from '../../../../tooling/acceptance/cases.ts';
import { temporaryFolder } from '../../../../tooling/acceptance/hancrafted.ts';
import { support } from './setups.ts';

const commitThenEdit: Setup = (project) => {
  const aside = temporaryFolder();
  cpSync(join(project, 'then/edit'), aside, { recursive: true });
  rmSync(join(project, 'then'), { recursive: true });
  support.setups['committed on main'](project);
  cpSync(aside, project, { recursive: true });
};

export const droppedPackSupport = { setups: { ...support.setups, 'committed on main, then edited': commitThenEdit } };
