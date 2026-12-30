import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runHancrafted, temporaryFolder } from '../../../tooling/suites/acceptance/support/hancrafted.ts';

const COMMANDS = ['markdown', 'init', 'update', 'adr', 'verify', 'slot'];

const LISTED = [...COMMANDS, 'evals?', 'version'];

const notListedIn = (help: string): string[] =>
  LISTED.filter((name) => !new RegExp(`^\\s*${name}\\s+\\w`, 'm').test(help));

describe('success cases', () => {
  it('lists every command with a summary, and the options, in the help of the program', () => {
    // ARRANGE
    const cwd = temporaryFolder();
    const options = ['--help', '--version'];

    // ACT
    const outcome = runHancrafted(['--help'], { cwd });
    const missingOptions = options.filter((option) => !outcome.stdout.includes(option));

    // ASSERT
    expect(outcome).toEqual({ status: 0, stdout: expect.any(String), stderr: '' });
    expect(notListedIn(outcome.stdout)).toEqual([]);
    expect(missingOptions).toEqual([]);
  });

  it.each(COMMANDS)('chooses %s, which answers --help with its own usage', (name) => {
    // ARRANGE
    const cwd = temporaryFolder();
    const usageOfTheCommand = new RegExp(`^usage: hancrafted ${name}\\b`, 'i');

    // ACT
    const outcome = runHancrafted([name, '--help'], { cwd });

    // ASSERT
    expect(outcome).toEqual({ status: 0, stdout: expect.stringMatching(usageOfTheCommand), stderr: '' });
  });

  it('prints a semantic version for -V', () => {
    // ARRANGE
    const cwd = temporaryFolder();
    const semanticVersion = /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?\n$/;

    // ACT
    const outcome = runHancrafted(['-V'], { cwd });

    // ASSERT
    expect(outcome).toEqual({ status: 0, stdout: expect.stringMatching(semanticVersion), stderr: '' });
  });
});

describe('failure cases', () => {
  it.each([[['no-such-command']], [['--no-such-flag']], [['no-such-command', '--help']]])(
    'refuses %j with exit 2 and names the first word on stderr only',
    (args) => {
      // ARRANGE
      const cwd = temporaryFolder();
      const [unknown = ''] = args;

      // ACT
      const outcome = runHancrafted(args, { cwd });

      // ASSERT
      expect(outcome).toEqual({ status: 2, stdout: '', stderr: expect.stringContaining(unknown) });
    },
  );

  it('shows the commands to choose from after an unknown one', () => {
    // ARRANGE
    const cwd = temporaryFolder();

    // ACT
    const outcome = runHancrafted(['no-such-command'], { cwd });

    // ASSERT
    expect(notListedIn(outcome.stderr)).toEqual([]);
  });
});

describe('edge cases', () => {
  it.each([[[]], [['-h']]])('answers %j with the help of the program', (args) => {
    // ARRANGE
    const cwd = temporaryFolder();

    // ACT
    const outcome = runHancrafted(args, { cwd });

    // ASSERT
    expect(outcome).toEqual({ status: 0, stdout: expect.any(String), stderr: '' });
    expect(notListedIn(outcome.stdout)).toEqual([]);
  });

  it.each(['init', 'update', 'adr'])('writes nothing when it only shows the help of %s', (name) => {
    // ARRANGE
    const cwd = temporaryFolder();

    // ACT
    runHancrafted([name, '--help'], { cwd });

    // ASSERT
    expect(readdirSync(cwd)).toEqual([]);
  });
});
