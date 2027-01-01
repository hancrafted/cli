import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Setup } from '../../../../tooling/acceptance/cases.ts';
import { CONFIG_FILE, git, runHancrafted, type Variables } from '../../../../tooling/acceptance/hancrafted.ts';
import { support } from './setups.ts';

export const SET_UP = 'the project that the case init/success/sets-up-the-chosen-integrations leaves';
const ON_TOP = 'then the input on top (package.json and harness.config.json merged)';

export function setupNamed(name: string): Setup {
  const setup = support.setups?.[name];
  if (setup === undefined) throw new Error(`the suite has no setup ${name}`);
  return setup;
}

export const setUpProject = (project: string): Variables => setupNamed(`${SET_UP}, ${ON_TOP}`)(project) ?? {};

export function commitAll(project: string): void {
  git(project, 'add', '--all');
  if (git(project, 'status', '--porcelain') !== '') git(project, 'commit', '--quiet', '--message', 'state');
}

export function runAndCommit(project: string, env: Variables, ...args: readonly string[]): void {
  const { status, stderr } = runHancrafted(args, { cwd: project, env });
  if (status !== 0) throw new Error(`hancrafted ${args.join(' ')} exited ${status}: ${stderr}`);
  commitAll(project);
}

type Json = Record<string, unknown>;

export function editJson(project: string, path: string, change: (value: Json) => Json): void {
  const file = join(project, path);
  const before = readFileSync(file, 'utf8');
  const after = `${JSON.stringify(change(JSON.parse(before) as Json), null, 2)}\n`;
  if (after === before) throw new Error(`the setup changes nothing in ${path}`);
  writeFileSync(file, after);
  commitAll(project);
}

export const editConfig = (project: string, values: Json): void =>
  editJson(project, CONFIG_FILE, (config) => ({ ...config, ...values }));
