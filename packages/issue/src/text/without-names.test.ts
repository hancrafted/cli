import { describe, expect, it } from 'vitest';
import { withoutNames } from './without-names.pure.ts';

const NAMES = { homes: ['/Users/octo', '/home/octo'], host: 'Octo-Mac.local', user: 'octo' };

describe('success cases', () => {
  it.each([
    ['/Users/octo/tools/a.ts', '<home>/tools/a.ts'],
    ['/home/octo', '<home>'],
    ['-I/Users/octo/a', '-I<home>/a'],
    ['octo@octo-mac.local: denied', '<user>@<host>: denied'],
    ['on OCTO-MAC, by octo.', 'on <host>, by <user>.'],
  ])('takes the names of this machine out of %j', (text, expected) => {
    // ARRANGE
    const names = NAMES;
    // ACT
    const actual = withoutNames(text, names);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each(['octopus', 'octo_1', 'bocto', '/Users/octopus/a'])('leaves the longer word %j', (text) => {
    // ARRANGE
    const names = NAMES;
    // ACT
    const actual = withoutNames(text, names);
    // ASSERT
    expect(actual).toBe(text);
  });
});

describe('edge cases', () => {
  it('replaces nothing for a name of fewer than three characters', () => {
    // ARRANGE
    const names = { homes: ['/', ''], host: '', user: 'me' };
    // ACT
    const actual = withoutNames('/a tells me nothing', names);
    // ASSERT
    expect(actual).toBe('/a tells me nothing');
  });

  it('reads the characters of a name as they are', () => {
    // ARRANGE
    const names = { homes: ['/Users/a+b'], host: 'x.y', user: 'a+b' };
    // ACT
    const actual = withoutNames('/Users/a+b x.y xzy aab', names);
    // ASSERT
    expect(actual).toBe('<home> <host> xzy aab');
  });
});
