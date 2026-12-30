import { describe, expect, it } from 'vitest';
import { publicText } from './public-text.pure.ts';

const NAMES = { homes: ['/Users/octo', '/home/octo'], host: 'Octo-Mac.local', user: 'octo' };

const line = (text: string, names = NAMES) => publicText(text, { names, as: 'line', most: 100 });

const lines = (text: string, most = 100) => publicText(text, { names: NAMES, as: 'lines', most });

describe('success cases', () => {
  it.each([
    ['/Users/octo/tools/a.ts', '<home>/tools/a.ts'],
    ['/home/octo', '<home>'],
    ['-I/Users/octo/a', '-I<home>/a'],
    ['octo@octo-mac.local: denied', '<user>@<host>: denied'],
    ['on OCTO-MAC, by octo.', 'on <host>, by <user>.'],
    ['x_octo-user octo_1 _octo_ -Users-octo-tools', 'x_<user>-user <user>_1 _<user>_ -Users-<user>-tools'],
  ])('takes the names of this machine out of %j', (text, expected) => {
    // ARRANGE
    const given = text;
    // ACT
    const actual = [line(given), lines(given)];
    // ASSERT
    expect(actual).toEqual([expected, expected]);
  });
});

describe('failure cases', () => {
  it.each([
    ['coloured', '\u001b[36mocto\u001b[39m'],
    ['coloured by an escape of one character', '\u009b1;36mocto\u009bm'],
    ['coloured inside', 'o\u001b[36mct\u001b[1mo'],
    ['coloured, after the check wrote a space for each control character', ' [36mocto [39m'],
    ['coloured inside, after the check wrote a space', 'oc [36mto [m'],
    ['the text of a link of the terminal', '\u001b]8;;https://example.com\u0007octo\u001b]8;;\u001b\\'],
    ['split by NUL', 'oc\u0000to'],
    ['split by NUL, after the check wrote a space', 'oc to'],
    ['split by a byte order mark', 'oc\ufeffto'],
    ['split by a form feed', 'oc\fto'],
    ['split by a zero-width space', 'o\u200bct\u200b\u200bo'],
  ])('finds a name that is %s', (_name, text) => {
    // ARRANGE
    const given = `by ${text}: denied`;
    // ACT
    const actual = [line(given), lines(given)];
    // ASSERT
    expect(actual.map((each) => each.replaceAll('  ', ' '))).toEqual(['by <user>: denied', 'by <user>: denied']);
  });

  it.each([String.raw`\n`, String.raw`\r`, String.raw`\t`])('finds a name after the escape %s of JSON', (escape) => {
    // ARRANGE
    const text = `"a${escape}octo${escape}b"`;
    // ACT
    const actual = [line(text), lines(text)];
    // ASSERT
    expect(actual).toEqual(Array(2).fill(`"a${escape}<user>${escape}b"`));
  });

  it('finds a coloured name that touches the next word', () => {
    // ARRANGE
    const text = '\u001b[36mocto\u001b[39mlogged in';
    // ACT
    const actual = lines(text);
    // ASSERT
    expect(actual).toBe('<user>logged in');
  });

  it('replaces a name before it cuts, so no part of it stays at the limit', () => {
    // ARRANGE
    const text = 'octo octo';
    // ACT
    const actual = [lines(text, 2), publicText(text, { names: NAMES, as: 'line', most: 2 })];
    // ASSERT
    expect(actual).toEqual(['…r>', '<u…']);
  });

  it.each(['octopus', 'bocto', '1octo', '/Users/octopus/a', 'wait [5m] and [30ms], see [mode]'])(
    'leaves the longer word and the brackets in %j',
    (text) => {
      // ARRANGE
      const given = text;
      // ACT
      const actual = lines(given);
      // ASSERT
      expect(actual).toBe(text);
    },
  );
});

describe('edge cases', () => {
  it('replaces nothing for a name of fewer than three characters', () => {
    // ARRANGE
    const names = { homes: ['/', ''], host: '', user: 'me' };
    // ACT
    const actual = line('/a tells me nothing', names);
    // ASSERT
    expect(actual).toBe('/a tells me nothing');
  });

  it('reads the characters of a name as they are', () => {
    // ARRANGE
    const names = { homes: ['/Users/a+b'], host: 'x.y', user: 'a+b' };
    // ACT
    const actual = line('/Users/a+b x.y xzy aab', names);
    // ASSERT
    expect(actual).toBe('<home> <host> xzy aab');
  });

  it('keeps the lines of an output and makes one line of a reason', () => {
    // ARRANGE
    const text = 'a\u0007\u202Eb\r\n\tc\rd\n';
    // ACT
    const actual = [lines(text), line(text)];
    // ASSERT
    expect(actual).toEqual(['ab\n\tc\nd', 'ab c d']);
  });
});
