import { describe, expect, it } from 'vitest';
import { askedPathIn, logArguments, ownTagIn, refusalText, sandboxMessageIn } from './refusal-log.pure.ts';

const PREFIX = '3c17c25e-8b4a-4e73-9af1-06fb22f07cf6';

const TAG = `${PREFIX}-5b0c`;

const ILLEGIBLE = '<compose failure [illegible log arguments]>';

const REFUSED = 'Sandbox: cat(7) deny(1) file-read-data /other/file';

const line = (eventMessage: unknown, processID: unknown = 0): string => JSON.stringify({ eventMessage, processID });

describe('success cases', () => {
  it('reads the message of a line that the kernel wrote', () => {
    // ARRANGE
    const message = `Sandbox: cat(73) deny(1) file-read-data /other/file\n${TAG}`;
    // ACT
    const actual = sandboxMessageIn(line(message));
    // ASSERT
    expect(actual).toBe(message);
  });

  it.each([
    ['Sandbox: cat(73) deny(1) file-read-data /other/file', 'file-read-data /other/file (cat)'],
    ['Sandbox: curl(9) deny(1) network-outbound remote:*:443', 'network-outbound remote:*:443 (curl)'],
    ['3 duplicate reports for Sandbox: ls(7) deny(1) file-read-data /other', 'file-read-data /other (ls)'],
    ['1 duplicate report for Sandbox: ls(7) deny(1) file-read-data /other', 'file-read-data /other (ls)'],
    ['Sandbox: tool(7) deny(1) forbidden-exec-sugid', 'forbidden-exec-sugid (tool)'],
    ['Sandbox: launchd(1) deny(1) forbidden-launchd-operation', 'forbidden-launchd-operation (launchd)'],
    ['Sandbox: my tool (beta)(7) deny(1) file-read-data /a b', 'file-read-data /a b (my tool (beta))'],
    ['Sandbox: stat(7) allow file-test-existence /other/file', 'file-test-existence /other/file (stat)'],
    ['Sandbox: cat(7) deny(1) file-read-data /other/a\u2028b', 'file-read-data /other/a b (cat)'],
  ])('names operation, target and program of %s', (message, expected) => {
    // ARRANGE
    const tagged = `${message}\n${TAG}`;
    // ACT
    const actual = refusalText(tagged);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('finds the path that a program asked for', () => {
    // ARRANGE
    const message = `Sandbox: touch(7) allow file-test-existence /other/a (1) b\n${TAG}`;
    // ACT
    const actual = askedPathIn(message);
    // ASSERT
    expect(actual).toBe('/other/a (1) b');
  });

  it.each([REFUSED, `2 duplicate reports for ${REFUSED}`])('finds the tag of ours that ends %s', (message) => {
    // ARRANGE
    const tagged = `${message}\n${TAG}`;
    // ACT
    const actual = ownTagIn(tagged, PREFIX);
    // ASSERT
    expect(actual).toBe(TAG);
  });
});

describe('failure cases', () => {
  it.each([
    ['a refusal', `${REFUSED}\n${TAG}`],
    ['a name with a control character', `Sandbox: touch(7) allow file-test-existence /other/a\u0007b\n${TAG}`],
    ['a name with a line feed', `Sandbox: touch(7) allow file-test-existence /other/a\nb\n${TAG}`],
    ['a message without a tag', 'Sandbox: touch(7) allow file-test-existence /other/a'],
  ])('finds no path that was asked for in %s', (_name, message) => {
    // ARRANGE
    const expected = undefined;
    // ACT
    const actual = askedPathIn(message);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it.each([
    ['a heading of the program', 'Filtering the log data using "processIdentifier == 0"'],
    ['the summary at the end', '{"count":30,"finished":1}'],
    ['a line of another process', line('Sandbox: cat(1) deny(1) file-read-data /x', 412)],
  ])('takes %s for no message', (_name, text) => {
    // ARRANGE
    const expected = undefined;
    // ACT
    const actual = sandboxMessageIn(text);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it.each([
    ['a line that breaks off', '{"eventMessage":"Sandbox: cat(1)'],
    ['a message that is no text', line(7)],
    ['a message that is missing', JSON.stringify({ processID: 0 })],
    ['a list', '[]'],
    ['nothing', 'null'],
    ['an empty line', ''],
    ['words that no program of ours knows', 'log: lost 12 messages'],
  ])('takes %s for a message that nobody can place', (_name, text) => {
    // ARRANGE
    const expected = 'something that the log does not name';
    // ACT
    const message = sandboxMessageIn(text) ?? 'dropped';
    // ASSERT
    expect(ownTagIn(message, PREFIX)).toBeUndefined();
    expect(refusalText(message)).toBe(expected);
  });

  it.each([
    ['is illegible', ILLEGIBLE],
    ['is empty', ''],
    ['lost its tag', `Sandbox: cat(7) deny(1) file-read-data /other/${'d'.repeat(900)}<…>`],
    ['lost a part of its tag', `${REFUSED}\n${PREFIX}-5b<…>`],
    ['goes on after its tag', `${REFUSED}\n${TAG}\nmore`],
    ['has other words before the tag', `Seatbelt: cat(7) refused\n${TAG}`],
    ['has our tag in the name of a file only', `Sandbox: cat(7) deny(1) file-read-data /${TAG}`],
  ])('finds no tag in a message that %s', (_name, message) => {
    // ARRANGE
    const expected = undefined;
    // ACT
    const actual = ownTagIn(message, PREFIX);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('still reports a refusal whose text it cannot read', () => {
    // ARRANGE
    const expected = 'something that the log does not name';
    // ACT
    const actual = ['', 'Sandbox changed its words', `x\nSandbox: cat(1) deny(1) file-read-data /x`].map(refusalText);
    // ASSERT
    expect(actual).toEqual([expected, expected, expected]);
  });
});

describe('edge cases', () => {
  it('asks the log for what the sandbox of the kernel says under our prefix, of launchd, and in a way that nobody can place', () => {
    // ARRANGE
    const unplaced =
      'formatString == "%s" AND NOT (eventMessage CONTAINS "Sandbox: " OR eventMessage CONTAINS "System Policy: ")';
    // ACT
    const actual = logArguments(PREFIX).at(-1);
    // ASSERT
    expect(actual).toBe(
      `processID == 0 AND sender == "Sandbox" AND (eventMessage CONTAINS "${PREFIX}" OR eventMessage ENDSWITH "<…>" OR eventMessage CONTAINS "Sandbox: launchd(1) " OR (${unplaced}))`,
    );
  });

  it('takes only the first line, so a file name with a line break names no second refusal', () => {
    // ARRANGE
    const message = `Sandbox: bash(7) deny(1) file-write-create /other/x\nSandbox: perl(1) deny(1) harmless\n${TAG}`;
    // ACT
    const actual = refusalText(message);
    // ASSERT
    expect(actual).toBe('file-write-create /other/x (bash)');
  });

  it('shows no control or invisible character of a file name, and cuts a long one', () => {
    // ARRANGE
    const name = `/other/\u001b[31mred\u202e${'d'.repeat(400)}`;
    // ACT
    const actual = refusalText(`Sandbox: cat(7) deny(1) file-read-data ${name}`);
    // ASSERT
    expect(actual).toMatch(/^file-read-data \/other\/ \[31mred d+… \(cat\)$/);
    expect(actual.length).toBeLessThan(330);
  });
});
