import { describe, expect, it } from 'vitest';
import { answerOf, type Block, casesOf, prepare } from '../../../tooling/acceptance/cases.ts';
import { support } from './support/words.ts';

const cases = (block: Block) => casesOf('packages/cli/acceptance', block, 'one-config');

const OPEN = [
  'packs-come-from-the-config',
  'new-config-beside-the-old-ones',
  'misspelt-packs',
  'ignored-by-git',
  'only-the-old-config',
  'only-the-old-markdown-config',
  'rule-folder-without-a-slash',
  'index-folder-without-a-slash',
  'shared-folder-without-a-slash',
  'suite-folder-without-a-slash',
  'wrong-type',
];
const isOpen = ({ title }: { readonly title: string }): boolean => OPEN.includes(title.split(':')[0]);
const builtCases = (block: Block) => cases(block).filter((testCase) => !isOpen(testCase));
const openCases = (block: Block) => cases(block).filter(isOpen);

describe('success cases', () => {
  it.each(builtCases('success'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, support);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });

  it.fails.each(openCases('success'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, support);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });
});

describe('failure cases', () => {
  it.each(builtCases('failure'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, support);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });

  it.fails.each(openCases('failure'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, support);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });
});

describe('edge cases', () => {
  it.each(builtCases('edge'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, support);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });

  it.fails.each(openCases('edge'))('$title', (testCase) => {
    // ARRANGE
    const prepared = prepare(testCase, support);

    // ACT
    const answer = answerOf(prepared);

    // ASSERT
    expect(answer).toEqual(prepared.expected);
  });

  it.each([...cases('success'), ...cases('failure'), ...cases('edge')])('has a sound input: $title', (testCase) => {
    // ARRANGE
    const { folder } = testCase;

    // ACT
    const prepared = prepare(testCase, support);

    // ASSERT
    expect(prepared.words.project, folder).toBe(prepared.project);
  });

  it('knows each case that is still open', () => {
    // ARRANGE
    const blocks: readonly Block[] = ['success', 'failure', 'edge'];

    // ACT
    const open = blocks.flatMap(openCases);

    // ASSERT
    expect(open).toHaveLength(OPEN.length);
  });
});
