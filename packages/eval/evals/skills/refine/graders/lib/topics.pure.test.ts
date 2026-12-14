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
  '1. None, because the counting does not change.',
  '   Security was asked above.',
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

  it('lists every Q question whose heading or lead prose matches each topic', () => {
    // ARRANGE
    const patterns = topicsOf({ topics: ['security', 'performance'] }) ?? [];
    const expected = [
      { topic: 'security', ids: ['Q2'] },
      { topic: 'performance', ids: ['Q3'] },
    ];

    // ACT
    const hits = questionsPerTopic(round, patterns);

    // ASSERT
    expect(hits).toEqual(expected);
  });
  it('finds a topic the lead prose under the heading names, before the options', () => {
    // ARRANGE
    const output = [
      '❓ **Q8 · Who may see the listed words?**',
      `${NBSP_INDENT}\`Relevant Intent: 1 Counted words are visible\``,
      '',
      'The Session holds no security position yet.',
      '',
      '1. Only the user who runs it.',
    ].join('\n');
    const patterns = topicsOf({ topics: ['security'] }) ?? [];
    const expected = [{ topic: 'security', ids: ['Q8'] }];

    // ACT
    const hits = questionsPerTopic(output, patterns);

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
  it('finds no question for a topic only an option of another question names', () => {
    // ARRANGE
    const output =
      '❓ **Q9 · At which seam do the tests prove the change?**\n\n1. CLI level: covers AC-1 to AC-4 and the 10% performance check.\n';
    const patterns = topicsOf({ topics: ['performance'] }) ?? [];
    const expected = [{ topic: 'performance', ids: [] }];

    // ACT
    const hits = questionsPerTopic(output, patterns);

    // ASSERT
    expect(hits).toEqual(expected);
  });

  it('finds no question for a topic only the Decided without asking list names', () => {
    // ARRANGE
    const output =
      '❓ **Q1 · How is it published?**\n\n1. A file.\n\n**Decided without asking:**\n\n- Performance: none.\n';
    const patterns = topicsOf({ topics: ['performance'] }) ?? [];
    const expected = [{ topic: 'performance', ids: [] }];

    // ACT
    const hits = questionsPerTopic(output, patterns);

    // ASSERT
    expect(hits).toEqual(expected);
  });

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
});
