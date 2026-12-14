import { describe, expect, it } from 'vitest';
import { questionsPerTopic, topicsOf } from './topics.pure.ts';

const NBSP_INDENT = ' '.repeat(9);
const round = [
  '❓ **Q1 · How is the ticket published?**',
  `${NBSP_INDENT}\`Relevant Intent: 4 Fewer support questions\``,
  '',
  '1. A local ticket file.',
  '',
  '---',
  '',
  '❓ **Q2 · What is the Security position?**',
  '',
  '1. No impact.',
  '',
  '---',
  '',
  '❓ **Q3 · What Performance budget applies?**',
  '',
  'Security was asked above.',
].join('\n');

describe('success cases', () => {
  it('reads each topic as a case-insensitive pattern', () => {
    // ARRANGE
    const config = { topics: ['security', 'perf'] };
    const expected = ['SECURITY', 'Performance'];

    // ACT
    const patterns = topicsOf(config) ?? [];

    // ASSERT
    expect(patterns.map((pattern, index) => pattern.test(expected[index] ?? ''))).toEqual([true, true]);
  });

  it('lists every Q question whose heading or body matches each topic', () => {
    // ARRANGE
    const patterns = topicsOf({ topics: ['security', 'performance'] }) ?? [];
    const expected = [
      { topic: 'security', ids: ['Q2', 'Q3'] },
      { topic: 'performance', ids: ['Q3'] },
    ];

    // ACT
    const hits = questionsPerTopic(round, patterns);

    // ASSERT
    expect(hits).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['no config', undefined],
    ['no topics', {}],
    ['an empty topic list', { topics: [] }],
    ['a topic that is not text', { topics: ['security', 7] }],
    ['a topic that is no valid pattern', { topics: ['(security'] }],
  ])('reads %s as no topics', (_name, config) => {
    // ARRANGE
    const input = config;

    // ACT
    const patterns = topicsOf(input);

    // ASSERT
    expect(patterns).toBeUndefined();
  });

  it('finds no question for a topic only the Relevant Intent line names', () => {
    // ARRANGE
    const patterns = topicsOf({ topics: ['support questions'] }) ?? [];
    const expected = [{ topic: 'support questions', ids: [] }];

    // ACT
    const hits = questionsPerTopic(round, patterns);

    // ASSERT
    expect(hits).toEqual(expected);
  });
});

describe('edge cases', () => {
  it.each([['**Decided without asking:**'], ['**Left to implementation:**']])(
    'ends the last question before the %s list that closes the round',
    (tail) => {
      // ARRANGE
      const output = `❓ **Q1 · How is it published?**\n\n1. A file.\n\n${tail}\n\n- Performance: none, because it is cheap.\n`;
      const patterns = topicsOf({ topics: ['performance'] }) ?? [];
      const expected = [{ topic: 'performance', ids: [] }];

      // ACT
      const hits = questionsPerTopic(output, patterns);

      // ASSERT
      expect(hits).toEqual(expected);
    },
  );

  it('reads only Q questions, not Calibration C questions or prose outside a question', () => {
    // ARRANGE
    const output = 'Security comes later.\n\n❓ **C2 · Which concerns, security included?**\n\n1. Product.\n';
    const patterns = topicsOf({ topics: ['security'] }) ?? [];
    const expected = [{ topic: 'security', ids: [] }];

    // ACT
    const hits = questionsPerTopic(output, patterns);

    // ASSERT
    expect(hits).toEqual(expected);
  });

  it('finds a topic in a Relevant Intent line written without backticks or indent only when it is in the body', () => {
    // ARRANGE
    const output =
      '❓ **Q1 · How is it measured?**\nRelevant Intent: 4 Fewer support questions\n\nFewer support questions need a number.\n';
    const patterns = topicsOf({ topics: ['support questions'] }) ?? [];
    const expected = [{ topic: 'support questions', ids: ['Q1'] }];

    // ACT
    const hits = questionsPerTopic(output, patterns);

    // ASSERT
    expect(hits).toEqual(expected);
  });
});
