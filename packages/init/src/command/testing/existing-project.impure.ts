import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { placeAt } from '@hancrafted/host/testing';
import type { AbsolutePath, Io, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach } from 'vitest';

import { setupAt } from '../../config/project-setup.testing.ts';
import { createInitCommand, createUpdateCommand } from '../../index.ts';
import { gitTestEnvironment, withPinnedGitConfig } from '../../testing.ts';
import type { Faking, Answer } from './existing-project.types.ts';

const assets = treeAssets(sourceTreeRoot());

export let root: AbsolutePath;

const cleanEnvironment = (): Record<string, string> => gitTestEnvironment(process.env);

export function git(...args: string[]): string {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', env: cleanEnvironment() });
  if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
  return result.stdout;
}

export const write = (relative: string, text: string): void => {
  mkdirSync(join(root, relative, '..'), { recursive: true });
  writeFileSync(join(root, relative), text);
};

export const read = (relative: string): string => readFileSync(join(root, relative), 'utf8');

export function committedRepository(files: Readonly<Record<string, string>>): void {
  git('init', '--quiet', '-b', 'main');
  for (const [relative, text] of Object.entries(files)) write(relative, text);
  git('add', '-A');
  git('-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--quiet', '-m', 'start');
}

const SPEC_PREFIXED = /^[~^]/;

const EXACT_VERSION = /^\d+\.\d+\.\d+$/;

function savedRange(version: string): string {
  if (SPEC_PREFIXED.test(version)) return version;
  if (EXACT_VERSION.test(version)) return `~${version}`;
  return `~${version === '' || version === 'latest' ? '1' : version}.0.0`;
}

function saveDevDependencies(args: readonly string[]): void {
  const specs = args.slice(1).filter((arg) => !arg.startsWith('--'));
  const document = JSON.parse(read('package.json')) as { devDependencies?: Record<string, string> };
  const saved = { ...document.devDependencies };
  for (const spec of specs) {
    const at = spec.lastIndexOf('@');
    saved[at > 0 ? spec.slice(0, at) : spec] = savedRange(at > 0 ? spec.slice(at + 1) : '');
  }
  write('package.json', `${JSON.stringify({ ...document, devDependencies: saved }, null, 2)}\n`);
}

function withHome<P extends ReturnType<typeof nodePorts>>(ports: P, home: string | undefined): P {
  if (home === undefined) return ports;
  const { machine } = ports;
  const baseEnvironment: typeof machine.baseEnvironment = (extra = {}, omit) =>
    machine.baseEnvironment({ HOME: home, ...extra }, omit);
  return { ...ports, machine: { ...machine, baseEnvironment } };
}

function setHooksPathWhenPreparing({ command, args, cwd }: ProcessRequest): void {
  if (command === 'npm' && args.join(' ') === 'run prepare') {
    git('config', '--local', 'core.hooksPath', `${relative(root, cwd)}/.husky/_`);
  }
}

function fakePorts(ran: string[], { npmSaves = false, globalConfig, home }: Faking) {
  const real = nodePorts(assets);
  const run = async (request: ProcessRequest) => {
    if (request.command === 'git') return real.proc.run(request);
    ran.push(`${request.command} ${request.args.join(' ')}`);
    if (npmSaves && request.command === 'npm' && request.args[0] === 'install') saveDevDependencies(request.args);
    if (npmSaves) setHooksPathWhenPreparing(request);
    return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
  };
  return withHome(withPinnedGitConfig({ ...real, proc: { ...real.proc, run } }, globalConfig), home);
}

export async function runCommand(command: 'init' | 'update', argv: string[], faking: Faking): Promise<Answer> {
  const ran: string[] = [];
  const ports = fakePorts(ran, faking);
  const create = command === 'init' ? createInitCommand : createUpdateCommand;
  let out = '';
  let err = '';
  const io: Io = { out: (text) => void (out += text), err: (text) => void (err += text), readStdin: async () => '' };
  const cwd = (faking.folder === undefined ? root : join(root, faking.folder)) as AbsolutePath;
  const code = await create(ports, setupAt(ports, cwd, '9.9.9')).run(argv, io, placeAt(cwd));
  return { code, out, err, ran };
}

export const init = (argv: string[], faking: Faking = {}): Promise<Answer> => runCommand('init', argv, faking);

export const update = (argv: string[]): Promise<Answer> => runCommand('update', argv, { npmSaves: true });

export function commitAll(): void {
  git('add', '-A');
  git('-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--quiet', '-m', 'init');
}

export function freshRoot(): void {
  rmSync(root, { recursive: true, force: true });
  root = realpathSync(mkdtempSync(join(tmpdir(), 'init-existing-'))) as AbsolutePath;
}

export const PACKAGE_JSON = `${JSON.stringify({ name: 'app', version: '1.0.0', scripts: { build: 'tsc' } }, null, 2)}\n`;

export const MINE = '{ "ignore": ["mine/**"] }\n';

export function startEachTestInEmptyFolder(): void {
  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'init-existing-'))) as AbsolutePath;
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
    rmSync(`${root}.gitconfig`, { force: true });
    rmSync(`${root}.link`, { force: true });
    rmSync(`${root}.elsewhere`, { recursive: true, force: true });
    rmSync(`${root}.include`, { force: true });
  });
}
