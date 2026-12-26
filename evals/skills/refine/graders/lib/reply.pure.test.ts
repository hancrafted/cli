import { describe, expect, it } from 'vitest';

import {
  decidedItems,
  decisionLine,
  isAsked,
  lastNonEmptyLine,
  missingHintWords,
  namesRecommendation,
} from './reply.pure.ts';

const ROUND = [
  '**Focus:** sentence end',
  '',
  '**❓ Q2 · Sentence end**',
  '1. A full stop',
  '',
  '---',
  '',
  '**Decided without asking**',
  '- Q3 Default output: unchanged, my recommendation, since record 0001 asks for it.',
  '- Wording: plain.',
  '',
  'Reply by number.',
].join('\n');

describe('success cases', () => {
  it('reads the last non-empty line', () => {
    // ARRANGE
    const output = 'a\n\nb  \n\n';

    // ACT
    const last = lastNonEmptyLine(output);

    // ASSERT
    expect(last).toBe('b');
  });

  it('lists no missing word when the hint names all three', () => {
    // ARRANGE
    const hint = 'Reply by number (`Q1: 1`), `skip`, `Q1: 1+2` or in your own words.';

    // ACT
    const missing = missingHintWords(hint);

    // ASSERT
    expect(missing).toEqual([]);
  });

  it('finds an asked heading and the decided items of a question', () => {
    // ARRANGE
    const asked = 'Q2';
    const decided = 'Q3';

    // ACT
    const result = [isAsked(ROUND, asked), decidedItems(ROUND, decided).length, isAsked(ROUND, decided)];

    // ASSERT
    expect(result).toEqual([true, 1, false]);
  });

  it('finds a decision line and a recommendation word', () => {
    // ARRANGE
    const file = '- Explore: Q1 name.\n- Explore: Q3 skipped, recommendation 1.\n';

    // ACT
    const line = decisionLine(file, 'Q3');

    // ASSERT
    expect(namesRecommendation(line ?? '')).toBe(true);
  });
});

describe('failure cases', () => {
  it('names the missing words of a hint', () => {
    // ARRANGE
    const hint = 'Reply by number (`Q1: 1`) or in your own words.';

    // ACT
    const missing = missingHintWords(hint);

    // ASSERT
    expect(missing).toEqual(['skip', '1+2']);
  });

  it('finds no decision line for another question', () => {
    // ARRANGE
    const file = '- Explore: Q1 name.\n';

    // ACT
    const line = decisionLine(file, 'Q3');

    // ASSERT
    expect(line).toBeUndefined();
  });
});

describe('edge cases', () => {
  it('finds no decided item when the round has no Decided section', () => {
    // ARRANGE
    const output = '**❓ Q3 · Default**\n';

    // ACT
    const items = decidedItems(output, 'Q3');

    // ASSERT
    expect(items).toEqual([]);
  });

  it('does not mistake Q30 for Q3', () => {
    // ARRANGE
    const output = '**Q30 · Other**\n';

    // ACT
    const asked = isAsked(output, 'Q3');

    // ASSERT
    expect(asked).toBe(false);
  });
});
