import { describe, expect, it } from 'vitest';

import { route, unknownCommandText, usageText } from './dispatch.pure.ts';

const commands = [{ name: 'markdown', summary: 'Check markdown' }] as const;

describe('success cases', () => {
  it('hands the rest of argv to the named command', () => {
    // ARRANGE
    const argv = ['markdown', 'check', '--body'];
    // ACT
    const actual = route(argv);
    // ASSERT
    expect(actual).toEqual({ kind: 'run', name: 'markdown', argv: ['check', '--body'] });
  });

  it('lists every command with its summary', () => {
    // ARRANGE
    const expected = [
      'Usage: hancrafted <command> [flags]',
      '',
      'Commands:',
      '  markdown  Check markdown',
      '  version   Print the hancrafted version',
      '',
      'Options:',
      '  --root <dir>     Work in this folder; needs --config',
      '  --config <file>  Read the settings from this file',
      '  -h, --help       Show this help',
      '  -V, --version    Print the hancrafted version',
      '',
    ].join('\n');
    // ACT
    const actual = usageText(commands);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('routes version, --version and -V to the version answer', () => {
    // ARRANGE
    const argvs = [['version'], ['--version'], ['-V']];
    // ACT
    const actual = argvs.map((argv) => route(argv));
    // ASSERT
    expect(actual).toEqual(argvs.map(() => ({ kind: 'version', argv: [] })));
  });
});

describe('failure cases', () => {
  it('names the unknown command before the usage', () => {
    // ARRANGE
    const expected = `hancrafted: unknown command 'nope'\n\n${usageText(commands)}`;
    // ACT
    const actual = unknownCommandText('nope', commands);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it('answers usage for no argument, --help and -h', () => {
    // ARRANGE
    const argvs = [[], ['--help'], ['-h']];
    // ACT
    const actual = argvs.map((argv) => route(argv));
    // ASSERT
    expect(actual).toEqual(argvs.map((argv) => ({ kind: 'usage', asked: argv.length > 0 })));
  });
});
