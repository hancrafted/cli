import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { cwd, useCopyOf } from './case-repository.impure.ts';
import { git, read, write } from './project-files.impure.ts';
import { GRADER_FILE, OXLINT, SEED_FILE } from './shipped-paths.pure.ts';

export const BY_HAND = 'export const byHand = 1;\n';

export const SEED_BY_HAND = 'declare const byHand: 1;\n';

export const IGNORED = 'coverage/';

export const handWritten = (): void => {
  useCopyOf('current');
  rmSync(join(cwd, '.hancrafted'), { recursive: true });
  write(cwd, GRADER_FILE, BY_HAND);
  write(cwd, SEED_FILE, SEED_BY_HAND);
  rmSync(join(cwd, OXLINT));
  write(cwd, '.gitignore', read(cwd, '.gitignore').replace(`${IGNORED}\n`, ''));
  git(cwd, 'add', '-A');
  git(cwd, '-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--quiet', '--amend', '--no-edit');
};
