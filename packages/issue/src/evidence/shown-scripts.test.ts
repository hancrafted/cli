import { describe, expect, it } from 'vitest';
import type { OfferedMove } from './move.types.ts';
import { shownAsTheyRan } from './shown-scripts.pure.ts';

const NAMES = { homes: ['/home/octo-user'], host: 'octo-host', user: 'octo-user' };

const offeredWith = (check: string, gone?: string): OfferedMove =>
  ({
    finding: { evidence: { check: { script: check }, ...(gone === undefined ? {} : { gone: { script: gone } }) } },
  }) as unknown as OfferedMove;

describe('success cases', () => {
  it('says that scripts without a name are shown as they ran', () => {
    // ARRANGE
    const offered = offeredWith('grep x src\n\texit 10\n', 'grep 127.0.0.1 a.ts:12:3; exit 20');
    // ACT
    const actual = shownAsTheyRan(offered, NAMES);
    // ASSERT
    expect(actual).toBe(true);
  });
});

describe('failure cases', () => {
  it.each([
    ['the check', offeredWith('cat /home/octo-user/x')],
    ['the gone script', offeredWith('exit 10', 'cat /home/octo-user/x')],
    ['a script with an address', offeredWith('curl 192.168.7.9')],
    ['a script with a UUID', offeredWith('echo 01234567-89ab-cdef-0123-456789abcdef')],
    ['a script that names a colour', offeredWith('printf "\u001B[31mred"')],
  ])('says that %s is not shown as it ran', (_name, offered) => {
    // ARRANGE
    const names = NAMES;
    // ACT
    const actual = shownAsTheyRan(offered, names);
    // ASSERT
    expect(actual).toBe(false);
  });
});

describe('edge cases', () => {
  it('has nothing to say about a ticket without evidence', () => {
    // ARRANGE
    const offered = undefined;
    // ACT
    const actual = shownAsTheyRan(offered, NAMES);
    // ASSERT
    expect(actual).toBe(true);
  });
});
