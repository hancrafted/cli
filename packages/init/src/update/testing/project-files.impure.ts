import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, readdirSync, readFileSync, readlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { gitTestEnvironment } from '../../testing.ts';

export const cleanEnvironment = (): Record<string, string> => gitTestEnvironment(process.env);

export function git(cwd: string, ...args: string[]): string {
  const result = spawnSync('git', args, { cwd, encoding: 'utf8', env: cleanEnvironment() });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout;
}

export function commitAll(cwd: string, message = 'commit'): void {
  git(cwd, 'add', '-A');
  git(
    cwd,
    '-c',
    'user.email=t@example.com',
    '-c',
    'user.name=t',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '--quiet',
    '-m',
    message,
  );
}

export function commitIfChanged(folder: string, message: string): void {
  if (git(folder, 'status', '--porcelain') !== '') commitAll(folder, message);
}

export const read = (cwd: string, relative: string): string => readFileSync(join(cwd, relative), 'utf8');

export const write = (cwd: string, relative: string, text: string): void => {
  mkdirSync(join(cwd, relative, '..'), { recursive: true });
  writeFileSync(join(cwd, relative), text);
};

export function snapshot(cwd: string, folder = ''): Record<string, string> {
  const found: Record<string, string> = {};
  for (const entry of readdirSync(join(cwd, folder), { withFileTypes: true })) {
    const relative = folder === '' ? entry.name : `${folder}/${entry.name}`;
    if (relative === '.git') continue;
    if (lstatSync(join(cwd, relative)).isSymbolicLink()) found[relative] = `-> ${readlinkSync(join(cwd, relative))}`;
    else if (entry.isDirectory()) Object.assign(found, snapshot(cwd, relative));
    else found[relative] = read(cwd, relative);
  }
  return found;
}
