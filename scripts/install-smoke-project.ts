import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describeRun, type Machine, type Ran, runOn } from './install-smoke-process.ts';

const GOOD_MESSAGE = 'feat: add the project\n\n### Added\n\n1. The project.\n\nSource: install smoke\n';
const BAD_MESSAGE = 'added some stuff';
const GOOD_SOURCE = 'export const greeting = (name: string): string => `hello ${name}`;\n';
const GOOD_TEST = `import { describe, expect, it } from 'vitest';
import { greeting } from './greeting.ts';

describe('success cases', () => {
  it('greets by name', () => {
    // ARRANGE
    const expected = 'hello Ada';
    // ACT
    const actual = greeting('Ada');
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it('keeps an empty name empty', () => {
    // ARRANGE
    const expected = 'hello ';
    // ACT
    const actual = greeting('');
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it('keeps spaces in a name', () => {
    // ARRANGE
    const expected = 'hello Ada Lovelace';
    // ACT
    const actual = greeting('Ada Lovelace');
    // ASSERT
    expect(actual).toBe(expected);
  });
});
`;
const BAD_SOURCE = "export const count: number = 'not a number';\n";

type Command = readonly [string, ...string[]];

class Stopped extends Error {}

async function mustPass(label: string, ran: Promise<Ran>): Promise<Ran> {
  const result = await ran;
  if (result.code !== 0) throw new Stopped(describeRun(label, result));
  console.log(`install smoke: ${label}: ok`);
  return result;
}

interface Refusal {
  label: string;
  message: string;
  reason: string;
}

async function refusedCommit(run: (command: Command) => Promise<Ran>, { label, message, reason }: Refusal) {
  const head = async () => (await run(['git', 'rev-parse', 'HEAD'])).output;
  const before = await head();
  const ran = await run(['git', 'commit', '-m', message]);
  if (ran.code === 0 || (await head()) !== before || !ran.output.includes(reason))
    return [describeRun(`${label} was not refused with '${reason}'`, ran)];
  console.log(`install smoke: ${label}: refused, as it should be`);
  return [];
}

async function setUp(machine: Machine, folder: string): Promise<void> {
  const run = (command: Command): Promise<Ran> => runOn(machine, command, { cwd: folder });
  await mustPass('git init', run(['git', 'init', '--quiet', '--initial-branch=main']));
  await mustPass('git user.name', run(['git', 'config', 'user.name', 'adopter']));
  await mustPass('git user.email', run(['git', 'config', 'user.email', 'adopter@localhost']));
  await mustPass('init --yes', runOn(machine, [machine.binary, 'init', '--yes'], { cwd: folder, live: true }));
  await mustPass('init pointed git at the hooks', run(['git', 'config', '--get', 'core.hooksPath']));
}

async function hookProblems(folder: string, run: (command: Command) => Promise<Ran>): Promise<string[]> {
  writeFileSync(join(folder, 'src', 'other.ts'), 'export const other = 1;\n');
  await mustPass('git add', run(['git', 'add', '-A']));
  const message = await refusedCommit(run, {
    label: 'a commit with a bad message',
    message: BAD_MESSAGE,
    reason: 'Commit message rejected',
  });
  writeFileSync(join(folder, 'src', 'other.ts'), BAD_SOURCE);
  await mustPass('git add', run(['git', 'add', '-A']));
  const code = await refusedCommit(run, {
    label: 'a commit with a type error',
    message: GOOD_MESSAGE,
    reason: 'FAIL in typecheck',
  });
  return [...message, ...code];
}

export async function projectProblems(machine: Machine): Promise<string[]> {
  const folder = join(machine.home, 'project');
  mkdirSync(folder);
  const run = (command: Command): Promise<Ran> => runOn(machine, command, { cwd: folder });
  try {
    await setUp(machine, folder);
    mkdirSync(join(folder, 'src'), { recursive: true });
    writeFileSync(join(folder, 'src', 'greeting.ts'), GOOD_SOURCE);
    writeFileSync(join(folder, 'src', 'greeting.test.ts'), GOOD_TEST);
    await mustPass('git add', run(['git', 'add', '-A']));
    await mustPass('a good commit', run(['git', 'commit', '-m', GOOD_MESSAGE]));
    await mustPass('verify all', run([machine.binary, 'verify', 'all']));
    return await hookProblems(folder, run);
  } catch (error) {
    if (error instanceof Stopped) return [error.message];
    throw error;
  }
}
