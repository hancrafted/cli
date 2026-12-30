import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import { nodeMachine } from '../node-machine.impure.ts';

const environment = nodeMachine().baseEnvironment(
  {
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'a',
    GIT_AUTHOR_EMAIL: 'a@a.invalid',
    GIT_COMMITTER_NAME: 'a',
    GIT_COMMITTER_EMAIL: 'a@a.invalid',
  },
  (name) => name.startsWith('GIT_'),
);

export function writeFiles(folder: string, files: Readonly<Record<string, string>>): void {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), text);
  }
}

export function temporaryFolder(prefix: string): AbsolutePath {
  return realpathSync(mkdtempSync(join(tmpdir(), prefix))) as AbsolutePath;
}

export function madeUpRepository(folder: string, files: Readonly<Record<string, string>>): AbsolutePath {
  writeFiles(folder, files);
  const git = (...args: string[]) => execFileSync('git', args, { cwd: folder, env: environment });
  git('init', '--quiet');
  git('add', '--all', '--force');
  git('commit', '--quiet', '--message', 'first');
  return folder as AbsolutePath;
}
