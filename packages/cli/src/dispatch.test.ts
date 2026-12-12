import { describe, expect, it } from 'vitest';
import { route, unknownCommandText, usageText } from './dispatch.pure.ts';

const commands = [{ name: 'markdown', summary: 'Check markdown' }] as const;

describe('route', () => {
  it('answers usage for no argument, --help and -h', () => {
    for (const argv of [[], ['--help'], ['-h']]) expect(route(argv)).toEqual({ kind: 'usage' });
  });

  it('hands the rest of argv to the named command', () => {
    expect(route(['markdown', 'check', '--body'])).toEqual({
      kind: 'run',
      name: 'markdown',
      argv: ['check', '--body'],
    });
  });
});

describe('usage text', () => {
  it('lists every command with its summary', () => {
    expect(usageText(commands)).toBe('Usage: hancrafted <command> [flags]\n\nCommands:\n  markdown  Check markdown\n');
  });

  it('names the unknown command before the usage', () => {
    expect(unknownCommandText('nope', commands)).toBe(`hancrafted: unknown command 'nope'\n\n${usageText(commands)}`);
  });
});
