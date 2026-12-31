import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { hostAgentHarness } from '@hancrafted/host';
import { hostPorts } from '@hancrafted/host/testing';
import type { ProcessRequest } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { git, temporaryFolder, writeFiles } from '../../../tooling/acceptance/hancrafted.ts';
import {
  answered,
  answeringServer,
  commitRepository,
  dialOnly,
  KEYCHAIN,
  SANDBOX,
  TOKEN,
  watchTemporaryFolders,
} from './support/isolated-agents.ts';
import { PLAIN_SHELL } from './support/shell.ts';

const STAND_IN = [
  '#!/bin/bash',
  'files=$(git ls-files | tr "\\n" " ")',
  'found="$(cat payload.txt),$(git rev-list --count HEAD) commit,$(git remote | wc -l | tr -d " ") remotes,$files"',
  'echo changed > payload.txt; echo made > made.txt; git add --all; git commit --quiet --message inside',
  `printf '{"type":"assistant.message","data":{"content":"%s"}}\\n{"type":"result","exitCode":0}\\n' "$found"`,
].join('\n');

const outsideTheSandbox = ({ args, ...request }: ProcessRequest): ProcessRequest => {
  const [, , command = '', ...rest] = args;
  return { ...request, command, args: rest };
};

async function copyWorld() {
  const source = commitRepository(join(temporaryFolder(), 'source'), { 'payload.txt': 'first' }, STAND_IN);
  writeFiles(source, { 'payload.txt': 'second' });
  git(source, 'commit', '--quiet', '--all', '--message', 'second');
  writeFiles(source, { 'payload.txt': 'not committed', 'loose.txt': 'not committed' });
  const real = hostPorts({ ...PLAIN_SHELL, HOME: temporaryFolder(), PATH: process.env.PATH });
  const { made, fs } = watchTemporaryFolders(real.fs);
  const run = (request: ProcessRequest) => {
    if (request.command === KEYCHAIN) return Promise.resolve(answered({ stdout: TOKEN }));
    return real.proc.run(request.command === SANDBOX ? outsideTheSandbox(request) : request);
  };
  const machine = { ...real.machine, platform: 'darwin' };
  const ports = { ...real, fs, machine, proc: { ...real.proc, run }, dial: dialOnly(await answeringServer()) };
  const harness = hostAgentHarness(ports, { binaries: { copilot: './stand-in.sh' } });
  const start = (commit: string) =>
    harness.run({ agent: 'copilot', place: { kind: 'isolated', repository: source, commit }, message: 'try' });
  const state = () => [
    git(source, 'rev-parse', 'HEAD'),
    git(source, 'status', '--porcelain'),
    git(source, 'worktree', 'list'),
    readdirSync(source).sort(),
  ];
  return { source, start, state, made };
}

describe('success cases', () => {
  it('gives an agent the files of the commit, without history, remote or loose work', async () => {
    // ARRANGE
    const { start } = await copyWorld();
    const expected = 'second,1 commit,0 remotes,payload.txt stand-in.sh';

    // ACT
    const answer = await start('HEAD');

    // ASSERT
    expect(answer).toMatchObject({ output: expected, exitCode: 0 });
  });
});

describe('failure cases', () => {
  it('leaves the source as it was and no copy behind, whatever the agent changes and commits', async () => {
    // ARRANGE
    const { start, state, made } = await copyWorld();
    const before = state();
    const copies = 1;

    // ACT
    await start('HEAD');

    // ASSERT
    expect(state()).toEqual(before);
    expect(made).toHaveLength(copies);
    expect(made.filter((folder) => existsSync(folder))).toEqual([]);
  });

  it('starts nothing for a commit that does not exist', async () => {
    // ARRANGE
    const { start, made } = await copyWorld();
    const commit = 'no-such-commit';

    // ACT
    const answer = start(commit);

    // ASSERT
    await expect(answer).rejects.toThrow(commit);
    expect(made.filter((folder) => existsSync(folder))).toEqual([]);
  });
});

describe('edge cases', () => {
  it('takes an older commit when the task names one', async () => {
    // ARRANGE
    const { start } = await copyWorld();
    const expected = /^first,/;

    // ACT
    const answer = await start('HEAD~1');

    // ASSERT
    expect(answer.output).toMatch(expected);
  });

  it('brings a committed file along although .gitignore names it', async () => {
    // ARRANGE
    const { source, start } = await copyWorld();
    writeFiles(source, { '.gitignore': 'kept.log\n', 'kept.log': 'committed' });
    git(source, 'add', '--force', '.gitignore', 'kept.log');
    git(source, 'commit', '--quiet', '--message', 'ignored but committed');
    const expected = 'second,1 commit,0 remotes,.gitignore kept.log payload.txt stand-in.sh';

    // ACT
    const answer = await start('HEAD');

    // ASSERT
    expect(answer).toMatchObject({ output: expected, exitCode: 0 });
  });
});
