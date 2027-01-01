import { describe, expect, it } from 'vitest';

import { nodeMachine } from './node-machine.impure.ts';
import { collapseCaseVariants, shellCommandLine, toolFileNames } from './windows-spawn.pure.ts';

const CMD_SPECIAL = /[()[\]%!^"`<>&|;, *?\t]/;

function cmdUnescape(line: string): string {
  let text = '';
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index] ?? '';
    if (character === '^') {
      index += 1;
      text += line[index] ?? '';
    } else if (CMD_SPECIAL.test(character) && character !== ' ') {
      throw new Error(`cmd would act on an unescaped ${character} at ${index} in ${line}`);
    } else text += character;
  }
  return text;
}

interface Piece {
  text: string;
  toggles: boolean;
  next: number;
}

function backslashRun(line: string, from: number): Piece {
  let next = from;
  while (line[next] === '\\') next += 1;
  const slashes = next - from;
  if (line[next] !== '"') return { text: '\\'.repeat(slashes), toggles: false, next };
  const text = '\\'.repeat(Math.floor(slashes / 2)) + (slashes % 2 === 1 ? '"' : '');
  return { text, toggles: slashes % 2 === 0, next: next + 1 };
}

function pieceAt(line: string, index: number): Piece {
  const character = line[index] ?? '';
  if (character === '\\') return backslashRun(line, index);
  if (character === '"') return { text: '', toggles: true, next: index + 1 };
  return { text: character, toggles: false, next: index + 1 };
}

interface Parse {
  parsed: string[];
  current: string | undefined;
  quoted: boolean;
}

function msvcrtStep(line: string, index: number, state: Parse): number {
  if (line[index] === ' ' && !state.quoted) {
    if (state.current !== undefined) state.parsed.push(state.current);
    state.current = undefined;
    return index + 1;
  }
  const piece = pieceAt(line, index);
  state.current = (state.current ?? '') + piece.text;
  state.quoted = piece.toggles ? !state.quoted : state.quoted;
  return piece.next;
}

function msvcrtArguments(line: string): string[] {
  const state: Parse = { parsed: [], current: undefined, quoted: false };
  let index = 0;
  while (index < line.length) index = msvcrtStep(line, index, state);
  if (state.current !== undefined) state.parsed.push(state.current);
  return state.parsed;
}

const roundTrip = (args: readonly string[]): string[] =>
  msvcrtArguments(cmdUnescape(shellCommandLine('tool', args))).slice(1);

describe('success cases', () => {
  describe('shellCommandLine', () => {
    it('joins the command and its arguments with spaces and leaves plain words bare', () => {
      // ARRANGE
      const args = ['run', '-s', 'lint'];
      // ACT
      const actual = shellCommandLine('npm', args);
      // ASSERT
      expect(actual).toBe('npm run -s lint');
    });

    it('wraps an argument with whitespace or a shell metacharacter in double quotes and escapes inner quotes', () => {
      // ARRANGE
      const args = ['a b', 'x&y', 'say "hi"'];
      // ACT
      const actual = shellCommandLine('tool', args);
      // ASSERT
      expect(actual).toBe('tool ^"a^ b^" ^"x^&y^" ^"say^ \\^"hi\\^"^"');
    });

    it('reaches the program as the same arguments after cmd and the MSVCRT parser read the line', () => {
      // ARRANGE
      const table = [
        ['plain', '-s', '--flag=value'],
        ['a b', 'x&y', 'a|b', 'a<b>c', '(group)', 'semi;colon', 'comma,list'],
        ['say "hi"', 'a\\"b', 'a\\\\"b'],
        ['C:\\my dir\\', 'C:\\plain\\', 'two\\\\ trailing\\\\'],
        ['%PATH%', '!DELAYED!', 'caret^up', '*.ts', 'what?'],
      ];
      // ACT
      const actual = table.map(roundTrip);
      // ASSERT
      expect(actual).toEqual(table);
    });
  });

  describe('toolFileNames', () => {
    it('lists the .cmd shim and the .exe on win32', () => {
      // ARRANGE
      const platform = 'win32';
      // ACT
      const actual = toolFileNames('fallow', platform);
      // ASSERT
      expect(actual).toEqual(['fallow.cmd', 'fallow.exe']);
    });
  });
});

describe('failure cases', () => {
  describe('toolFileNames', () => {
    it('lists only the bare name on darwin and linux', () => {
      // ARRANGE
      const platforms = ['darwin', 'linux'];
      // ACT
      const actual = platforms.map((platform) => toolFileNames('fallow', platform));
      // ASSERT
      expect(actual).toEqual([['fallow'], ['fallow']]);
    });
  });
});

describe('edge cases', () => {
  describe('shellCommandLine', () => {
    it('keeps an empty argument as a quoted empty string instead of dropping it', () => {
      // ARRANGE
      const args = ['before', '', 'after'];
      // ACT
      const actual = [shellCommandLine('tool', args), roundTrip(args)];
      // ASSERT
      expect(actual).toEqual(['tool before ^"^" after', args]);
    });

    it('doubles the backslashes before the closing quote of an argument that ends in one', () => {
      // ARRANGE
      const args = ['C:\\my dir\\'];
      // ACT
      const actual = shellCommandLine('tool', args);
      // ASSERT
      expect(actual).toBe('tool ^"C:\\my^ dir\\\\^"');
    });

    it('escapes the percent signs, so cmd does not expand %VAR% in an argument', () => {
      // ARRANGE
      const args = ['%PATH%'];
      // ACT
      const actual = shellCommandLine('tool', args);
      // ASSERT
      expect(actual).toBe('tool ^"^%PATH^%^"');
    });

    it('escapes the metacharacters of a command path without quoting it', () => {
      // ARRANGE
      const command = 'C:\\Program Files\\nodejs\\node.exe';
      // ACT
      const actual = shellCommandLine(command, []);
      // ASSERT
      expect(actual).toBe('C:\\Program^ Files\\nodejs\\node.exe');
    });
  });

  describe('collapseCaseVariants', () => {
    it('keeps one entry per case-insensitive name, under the last spelling given, in first-seen order', () => {
      // ARRANGE
      const environment = nodeMachine({}).baseEnvironment({ Path: '/first', HOME: '/home', PATH: '/second' });
      // ACT
      const actual = collapseCaseVariants(environment);
      // ASSERT
      expect(actual).toEqual({ PATH: '/second', HOME: '/home' });
      expect(Object.keys(actual)).toEqual(['PATH', 'HOME']);
    });

    it('returns an empty environment unchanged', () => {
      // ARRANGE
      const environment = nodeMachine({}).baseEnvironment();
      // ACT
      const actual = collapseCaseVariants(environment);
      // ASSERT
      expect(actual).toEqual({});
    });
  });
});
