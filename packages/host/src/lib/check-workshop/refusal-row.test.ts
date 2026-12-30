import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { describe, expect, it } from 'vitest';
import { rowArguments } from './refusal-row.impure.ts';
import { isUnbroken, rowMarkIn, rowNumberIn, rowProfile } from './refusal-row.pure.ts';

const TAG = '3c17c25e-8b4a-4e73-9af1-06fb22f07cf6';

const OTHER_TAG = '3c17c25e-0000-4e73-9af1-06fb22f07cf6';

const SOURCE = { pid: 73, tag: TAG };

const SPAN = { from: 1010, to: 1040 };

const TIMES = [1000, 1010, 1020, 1030, 1040, 1050];

const marksAt = (times: readonly number[]) => times.map((time, index) => ({ number: index + 7, time }));

const allSeen = new Set([7, 8, 9, 10, 11, 12]);

const without = (...missing: number[]) => new Set([...allSeen].filter((number) => !missing.includes(number)));

describe('success cases', () => {
  it('reads number and time of a mark', () => {
    // ARRANGE
    const line = '12 1798597756548';
    // ACT
    const actual = rowMarkIn(line);
    // ASSERT
    expect(actual).toEqual({ number: 12, time: 1798597756548 });
  });

  it('reads the number of a refusal that our own process caused under our own tag', () => {
    // ARRANGE
    const message = `Sandbox: node(73) deny(1) file-write-create /private/var/iso-1/12\n${TAG}`;
    // ACT
    const actual = rowNumberIn(message, SOURCE);
    // ASSERT
    expect(actual).toBe(12);
  });

  it('calls a row unbroken when each number around the span was seen', () => {
    // ARRANGE
    const sight = { marks: marksAt(TIMES), seen: allSeen };
    // ACT
    const actual = isUnbroken(sight, SPAN);
    // ASSERT
    expect(actual).toBe(true);
  });
});

describe('failure cases', () => {
  it.each([
    ['another process', `Sandbox: node(74) deny(1) file-write-create /a/12\n${TAG}`],
    ['another tag', `Sandbox: node(73) deny(1) file-write-create /a/12\n${OTHER_TAG}`],
    ['our tag in a file name', `Sandbox: node(73) deny(1) file-write-create /a/12\n${TAG}\n${OTHER_TAG}`],
    [
      'our number in the name of a program',
      `Sandbox: x(73) deny(1) (99) deny(1) file-write-create /a/12\n${OTHER_TAG}`,
    ],
    ['another act', `Sandbox: node(73) deny(1) file-write-data /dev/dtracehelper\n${TAG}`],
    ['a file without a number', `Sandbox: node(73) deny(1) file-write-create /a/x12\n${TAG}`],
    ['a message without a tag', 'Sandbox: node(73) deny(1) file-write-create /a/12'],
  ])('finds no number of the row in a refusal of %s', (_name, message) => {
    // ARRANGE
    const expected = undefined;
    // ACT
    const actual = rowNumberIn(message, SOURCE);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('finds no number of a row that did not start', () => {
    // ARRANGE
    const message = `Sandbox: node(73) deny(1) file-write-create /a/12\n${TAG}`;
    // ACT
    const actual = rowNumberIn(message, { pid: undefined, tag: TAG });
    // ASSERT
    expect(actual).toBeUndefined();
  });

  it.each([
    ['a number inside the span was not seen', marksAt(TIMES), without(9)],
    ['the last number before the span was not seen', marksAt(TIMES), without(8)],
    ['the first number after the span was not seen', marksAt(TIMES), without(11)],
    ['nothing was seen', marksAt(TIMES), new Set<number>()],
    ['nothing was sent', [], new Set<number>()],
    ['the row began inside the span', marksAt(TIMES.slice(2)), allSeen],
    ['the row ended inside the span', marksAt(TIMES.slice(0, 4)), new Set([7, 8, 9, 10])],
    ['the row paused for 51 milliseconds', marksAt([1000, 1010, 1061]), new Set([7, 8, 9])],
    ['the clock went back', marksAt([1000, 1010, 1020, 1005, 1015, 1025, 1035, 1045]), new Set([...allSeen, 13, 14])],
    ['a mark is missing', marksAt(TIMES).filter(({ number }) => number !== 9), allSeen],
    ['a number was seen that nobody sent', marksAt(TIMES), new Set([...allSeen, 99])],
  ])('calls a row broken when %s', (_name, marks, seen) => {
    // ARRANGE
    const sight = { marks, seen };
    // ACT
    const actual = isUnbroken(sight, SPAN);
    // ASSERT
    expect(actual).toBe(false);
  });

  it.each(['', '12', '12 x', 'a warning of the runtime', '-1 1000', '12 1000 3'])('takes "%s" for no mark', (line) => {
    // ARRANGE
    const expected = undefined;
    // ACT
    const actual = rowMarkIn(line);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it('forgives a number that was lost outside the span, and a pause of 50 milliseconds', () => {
    // ARRANGE
    const sight = { marks: marksAt([1000, 1010, 1060, 1070]), seen: new Set([8, 9]) };
    // ACT
    const actual = isUnbroken(sight, SPAN);
    // ASSERT
    expect(actual).toBe(true);
  });

  it('refuses each write under the tag of the row, and gives it no network', () => {
    // ARRANGE
    const expected = ['(deny network*)', `(deny file-write* (with message "${TAG}"))`];
    // ACT
    const profile = rowProfile(TAG);
    // ASSERT
    expect(profile.split('\n').filter((line) => line.startsWith('(deny'))).toEqual(expected);
  });

  it('ends by itself when nobody reads it any more', async () => {
    // ARRANGE
    const child = spawn(process.execPath, rowArguments('/made-up'), { stdio: ['ignore', 'pipe', 'ignore'] });
    await once(child.stdout, 'data');
    // ACT
    child.stdout.destroy();
    const [code] = await once(child, 'exit');
    // ASSERT
    expect(code).not.toBe(0);
  });
});
