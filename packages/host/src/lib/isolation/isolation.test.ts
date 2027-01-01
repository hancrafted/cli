import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync } from 'node:fs';
import { rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, describe, expect, it } from 'vitest';

import { memoryPorts } from '../memory-ports.impure.ts';
import { nodeMachine } from '../node-machine.impure.ts';
import { nodePorts } from '../node-ports.impure.ts';
import { AGENT_ACCESS } from './agent-access.pure.ts';
import { openIsolation } from './isolation.impure.ts';
import type { IsolatedPlace, IsolationPorts } from './isolation.types.ts';

const access = AGENT_ACCESS.claude;

const cleanups: (() => unknown)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

const gitVariables = nodeMachine().baseEnvironment(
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

const git = (cwd: string, ...args: string[]): string =>
  execFileSync('git', args, { cwd, env: gitVariables, encoding: 'utf8' });

function commitAll(repository: string, message: string): void {
  git(repository, 'add', '--all', '--force');
  git(repository, 'commit', '--quiet', '--message', message);
}

function sourceWith(files: Record<string, string>): AbsolutePath {
  const repository = realpathSync(mkdtempSync(join(tmpdir(), 'isolation-source-'))) as AbsolutePath;
  cleanups.push(() => rmSync(repository, { recursive: true, force: true }));
  git(repository, 'init', '--quiet');
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(repository, name)), { recursive: true });
    writeFileSync(join(repository, name), text);
  }
  commitAll(repository, 'first');
  return repository;
}

function recordingPorts(): { ports: IsolationPorts; made: AbsolutePath[] } {
  const made: AbsolutePath[] = [];
  const node = nodePorts();
  const fs = {
    ...node.fs,
    makeTemporaryDirectory(prefix: string) {
      const folder = node.fs.makeTemporaryDirectory(prefix);
      made.push(folder);
      return folder;
    },
  };
  return { ports: { fs, proc: node.proc, machine: nodeMachine(process.env, 'darwin') }, made };
}

async function open(repository: AbsolutePath, commit = 'HEAD'): Promise<IsolatedPlace> {
  const place = await openIsolation(recordingPorts().ports, { repository, commit, access });
  cleanups.push(() => place.close());
  return place;
}

describe('success cases', () => {
  it('copies the files of the commit, and nothing later or untracked', async () => {
    // ARRANGE
    const repository = sourceWith({ 'kept.txt': 'first', 'folder/deep.txt': 'deep' });
    const first = git(repository, 'rev-parse', 'HEAD').trim();
    writeFileSync(join(repository, 'kept.txt'), 'second');
    commitAll(repository, 'second');
    writeFileSync(join(repository, 'untracked.txt'), 'local');
    // ACT
    const { root } = await open(repository, first);
    // ASSERT
    expect(readFileSync(join(root, 'kept.txt'), 'utf8')).toBe('first');
    expect(readFileSync(join(root, 'folder/deep.txt'), 'utf8')).toBe('deep');
    expect(existsSync(join(root, 'untracked.txt'))).toBe(false);
  });

  it('has one commit, no remote and no link back to the source', async () => {
    // ARRANGE
    const repository = sourceWith({ 'a.txt': 'a' });
    writeFileSync(join(repository, 'a.txt'), 'b');
    commitAll(repository, 'second');
    // ACT
    const { root } = await open(repository);
    // ASSERT
    expect(git(root, 'log', '--all', '--format=%s')).toBe('copy\n');
    expect([git(root, 'remote'), git(root, 'status', '--porcelain')]).toEqual(['', '']);
    expect(readFileSync(join(root, '.git/config'), 'utf8')).not.toContain(repository);
    expect(existsSync(join(root, '.git/objects/info/alternates'))).toBe(false);
  });

  it('gives a temporary folder inside the copy that git does not see', async () => {
    // ARRANGE
    const place = await open(sourceWith({ 'a.txt': 'a' }));
    const temporary = place.environment.additions.TMPDIR ?? '';
    // ACT
    writeFileSync(join(temporary, 'scratch'), 'x');
    // ASSERT
    expect([temporary.startsWith(`${place.root}/`), git(place.root, 'status', '--porcelain')]).toEqual([true, '']);
  });

  it('wraps a command for sandbox-exec and leaves the command and its arguments at the end', async () => {
    // ARRANGE
    const place = await open(sourceWith({ 'a.txt': 'a' }));
    // ACT
    const { command, args } = place.wrap('agent', ['-p', 'a "message"']);
    // ASSERT
    expect([command, args[0], ...args.slice(2)]).toEqual(['/usr/bin/sandbox-exec', '-p', 'agent', '-p', 'a "message"']);
  });

  it('removes the copy on close, a locked folder included, and again is no error', async () => {
    // ARRANGE
    const place = await open(sourceWith({ 'a.txt': 'a' }));
    mkdirSync(join(place.root, 'locked'));
    writeFileSync(join(place.root, 'locked/file'), 'x');
    chmodSync(join(place.root, 'locked'), 0o000);
    // ACT
    await place.close();
    await place.close();
    // ASSERT
    expect(existsSync(place.root)).toBe(false);
  });
});

describe('failure cases', () => {
  it('refuses another platform before it runs or creates anything', async () => {
    // ARRANGE
    const ports = memoryPorts({ platform: 'linux', variables: { HOME: '/home/someone' } });
    const request = { repository: '/repository' as AbsolutePath, commit: 'HEAD', access };
    // ACT
    const actual = openIsolation(ports, request);
    // ASSERT
    await expect(actual).rejects.toThrow('cannot isolate an agent on linux: isolation needs sandbox-exec');
    expect([ports.ran(), ports.fs.list('/' as AbsolutePath)]).toEqual([[], []]);
  });

  it('makes no temporary folder for a commit that does not exist', async () => {
    // ARRANGE
    const { ports, made } = recordingPorts();
    const repository = sourceWith({ 'a.txt': 'a' });
    // ACT
    const actual = openIsolation(ports, { repository, commit: 'no-such-commit', access });
    // ASSERT
    await expect(actual).rejects.toThrow(/cannot isolate: git rev-parse/);
    expect(made).toEqual([]);
  });

  it('removes what it made when a later step fails', async () => {
    // ARRANGE
    const { ports, made } = recordingPorts();
    const repository = sourceWith({ '.iso-tmp/taken': 'x' });
    // ACT
    const actual = openIsolation(ports, { repository, commit: 'HEAD', access });
    // ASSERT
    await expect(actual).rejects.toThrow('the commit already holds .iso-tmp');
    expect([made.length, made.filter((folder) => existsSync(folder))]).toEqual([1, []]);
  });

  it('takes a commit that looks like an option for a commit, which does not exist', async () => {
    // ARRANGE
    const repository = sourceWith({ 'a.txt': 'a' });
    // ACT
    const actual = open(repository, '--all');
    // ASSERT
    await expect(actual).rejects.toThrow(/cannot isolate/);
  });
});

describe('edge cases', () => {
  it('keeps the executable bit and a symlink that points out, and leaves its target alone on close', async () => {
    // ARRANGE
    const repository = sourceWith({ 'run.sh': '#!/bin/sh\n' });
    const target = join(sourceWith({ target: 't' }), 'target');
    chmodSync(target, 0o400);
    chmodSync(join(repository, 'run.sh'), 0o755);
    symlinkSync(target, join(repository, 'out'));
    commitAll(repository, 'links');
    const place = await open(repository);
    const copied = [statSync(join(place.root, 'run.sh')).mode & 0o111, readlinkSync(join(place.root, 'out'))];
    // ACT
    await place.close();
    // ASSERT
    expect([copied, statSync(target).mode & 0o777]).toEqual([[0o111, target], 0o400]);
  });

  it('copies from a linked worktree and counts every checkout as a source', async () => {
    // ARRANGE
    const main = sourceWith({ 'a.txt': 'a' });
    const linked = join(sourceWith({ 'b.txt': 'b' }), 'linked') as AbsolutePath;
    git(main, 'worktree', 'add', '--quiet', linked, '-b', 'other');
    const expected = [main, linked, `${main}/.git`].map((source) => `(subpath "${source}")`);
    // ACT
    const place = await open(linked);
    // ASSERT
    const closed = place.wrap('true', []).args[1]?.trimEnd().split('\n').at(-1) ?? '';
    expect(expected.filter((filter) => !closed.includes(filter))).toEqual([]);
  });
});
