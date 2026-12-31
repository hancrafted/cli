import { chmodSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { onTestFinished } from 'vitest';
import type { Setup } from '../../../../tooling/acceptance/cases.ts';
import { git } from '../../../../tooling/acceptance/hancrafted.ts';

function commitAll(project: string, message: string): void {
  git(project, 'add', '.');
  git(project, 'commit', '--quiet', '--message', message);
}

const setups: Readonly<Record<string, Setup>> = {
  'committed on main': (project) => commitAll(project, 'start'),
  'tag start, then a branch that adds added.md': (project) => {
    commitAll(project, 'start');
    git(project, 'tag', 'start');
    git(project, 'switch', '--quiet', '--create', 'topic');
    writeFileSync(join(project, 'added.md'), 'outside the scope of the ADR\n');
    commitAll(project, 'add');
  },
  'the ADR folder is read-only': (project) => {
    const folder = join(project, '.archgate/adrs');
    chmodSync(folder, 0o555);
    onTestFinished(() => chmodSync(folder, 0o755));
  },
};

export const support = { setups };
