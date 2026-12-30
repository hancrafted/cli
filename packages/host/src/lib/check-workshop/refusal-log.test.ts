import { describe, expect, it } from 'vitest';
import { isCut, logArguments, refusalText, sandboxMessageIn } from './refusal-log.pure.ts';

const TAG = '3c17c25e-8b4a-4e73-9af1-06fb22f07cf6';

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
    ['Sandbox: my tool (beta)(7) deny(1) file-read-data /a b', 'file-read-data /a b (my tool (beta))'],
  ])('names operation, target and program of %s', (message, expected) => {
    // ARRANGE
    const tagged = `${message}\n${TAG}`;
    // ACT
    const actual = refusalText(tagged);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['a heading of the program', 'Filtering the log data using "processIdentifier == 0"'],
    ['a line that breaks off', '{"eventMessage":"Sandbox: cat(1)'],
    ['the summary at the end', '{"count":30,"finished":1}'],
    ['a line of another process', line('Sandbox: cat(1) deny(1) file-read-data /x', 412)],
    ['a message that is no text', line(7)],
    ['a list', '[]'],
    ['nothing', 'null'],
  ])('takes %s for no message', (_name, text) => {
    // ARRANGE
    const expected = undefined;
    // ACT
    const actual = sandboxMessageIn(text);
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
  it('asks the log also for a message that lost its tag, because macOS cut it', () => {
    // ARRANGE
    const cut = `Sandbox: cat(7) deny(1) file-read-data /other/${'d'.repeat(900)}<…>`;
    // ACT
    const predicate = logArguments(TAG).at(-1);
    // ASSERT
    expect(predicate).toContain(`(eventMessage CONTAINS "${TAG}" OR eventMessage ENDSWITH "<…>")`);
    expect([isCut(cut), isCut(`${cut}\n${TAG}`)]).toEqual([true, false]);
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
