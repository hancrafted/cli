import { cpSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Setup } from '../../../../tooling/acceptance/cases.ts';
import { git, REPOSITORY, temporaryFolder } from '../../../../tooling/acceptance/hancrafted.ts';
import { support } from './setups.ts';

const STAGED = '.archgate/adrs/EVL-001-skill-eval-layout.md';
const UNEDITED = 'EVL-003-fixture-claims.rules.ts';

const commitThenEdit: Setup = (project) => {
  const aside = temporaryFolder();
  cpSync(join(project, 'then/edit'), aside, { recursive: true });
  rmSync(join(project, 'then'), { recursive: true });
  support.setups['committed on main'](project);
  cpSync(aside, project, { recursive: true });
  git(project, 'add', STAGED);
  cpSync(join(REPOSITORY, 'packages/adr/packs/adrs', UNEDITED), join(project, '.archgate/adrs', UNEDITED));
};

export const droppedPackSupport = {
  setups: {
    ...support.setups,
    'committed on main, then edited, one edit is staged and a shipped file is not committed': commitThenEdit,
  },
};
