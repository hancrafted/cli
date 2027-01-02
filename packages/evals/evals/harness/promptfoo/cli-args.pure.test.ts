import { describe, expect, it } from 'vitest';

import { parseArgs, PROMPTFOO_OPTIONS } from './cli-args.pure.ts';

describe('success cases', () => {
  it('takes the skill first and defaults the ref to HEAD', () => {
    // ARRANGE
    const expected = { skill: 'refine', ref: 'HEAD', regrade: false, traceContent: false, promptfooOptions: [] };

    // ACT
    const parsed = parseArgs(['refine']);

    // ASSERT
    expect(parsed).toEqual(expected);
  });

  it('takes --ref and hands the options of promptfoo on with their values', () => {
    // ARRANGE
    const expected = {
      skill: 'refine',
      ref: 'main',
      regrade: false,
      traceContent: false,
      promptfooOptions: [
        ['--filter-pattern', 'a'],
        ['--max-concurrency', '2'],
      ],
    };

    // ACT
    const parsed = parseArgs(['refine', '--ref', 'main', '--filter-pattern', 'a', '--max-concurrency', '2']);

    // ASSERT
    expect(parsed).toEqual(expected);
  });

  it('takes --regrade anywhere after the skill, leaving the options of promptfoo in order', () => {
    // ARRANGE
    const expected = {
      skill: 'refine',
      ref: 'HEAD',
      regrade: true,
      traceContent: false,
      promptfooOptions: [
        ['--max-concurrency', '2'],
        ['--filter-pattern', 'a'],
      ],
    };

    // ACT
    const parsed = parseArgs(['refine', '--max-concurrency', '2', '--regrade', '--filter-pattern', 'a']);

    // ASSERT
    expect(parsed).toEqual(expected);
  });

  it('takes --trace-content anywhere after the skill and keeps it from promptfoo', () => {
    // ARRANGE
    const expected = {
      skill: 'refine',
      ref: 'HEAD',
      regrade: false,
      traceContent: true,
      promptfooOptions: [['--max-concurrency', '2']],
    };

    // ACT
    const parsed = parseArgs(['refine', '--trace-content', '--max-concurrency', '2']);

    // ASSERT
    expect(parsed).toEqual(expected);
  });
});

describe('failure cases', () => {
  it('refuses --trace-content with --regrade, which calls no CLI and so has no content to trace', () => {
    // ARRANGE
    const refusal = '--trace-content has no effect with --regrade';

    // ACT
    const parse = () => parseArgs(['refine', '--regrade', '--trace-content']);

    // ASSERT
    expect(parse).toThrow(refusal);
  });

  it.each([[[]], [['--ref', 'main']], [['../x']]])('refuses %j, which names no skill', (argv) => {
    // ARRANGE
    const usage = /usage/;

    // ACT
    const parse = () => parseArgs(argv);

    // ASSERT
    expect(parse).toThrow(usage);
  });

  it.each([[['--ref', 'a', '--ref', 'b']], [['--ref=a', '--ref', 'b']]])('refuses a second --ref in %j', (others) => {
    // ARRANGE
    const refusal = '--ref takes one ref; run twice to compare refs';

    // ACT
    const parse = () => parseArgs(['refine', ...others]);

    // ASSERT
    expect(parse).toThrow(refusal);
  });

  it('refuses --ref without a value', () => {
    // ARRANGE
    const refusal = /--ref/;

    // ACT
    const parse = () => parseArgs(['refine', '--ref']);

    // ASSERT
    expect(parse).toThrow(refusal);
  });

  it.each([
    ['--share', ['--share']],
    ['-j', ['-j', '2']],
    ['--filter-targets', ['--filter-targets', 'claude']],
    ['--env-file=x', ['--env-file=x']],
    ['--regrade=yes', ['--regrade=yes']],
    ['--', ['--', '--repeat', '2']],
    ['second', ['second']],
    ['second', ['--repeat', '2', 'second']],
  ])('refuses %s in %j and names what promptfoo may get', (word, others) => {
    // ARRANGE
    const parts = [`'${word}'`, ...PROMPTFOO_OPTIONS, 'promptfooconfig.yaml'];

    // ACT
    const parse = () => parseArgs(['refine', ...others]);

    // ASSERT
    for (const part of parts) expect(parse).toThrow(part);
  });

  it.each([
    [['--repeat']],
    [['--repeat', '']],
    [['--repeat=']],
    [['--repeat', '--filter-pattern', 'a']],
    [['--repeat', '--regrade']],
  ])('refuses %j, where --repeat has no value', (others) => {
    // ARRANGE
    const refusal = '--repeat needs a value';

    // ACT
    const parse = () => parseArgs(['refine', ...others]);

    // ASSERT
    expect(parse).toThrow(refusal);
  });

  it.each(PROMPTFOO_OPTIONS.filter((option) => option !== '--filter-metadata'))(
    'refuses %s when it is given twice',
    (option) => {
      // ARRANGE
      const refusal = `${option} is given twice; keep one`;

      // ACT
      const parse = () => parseArgs(['refine', `${option}=2`, option, '3']);

      // ASSERT
      expect(parse).toThrow(refusal);
    },
  );
});

describe('edge cases', () => {
  it.each(PROMPTFOO_OPTIONS)('takes %s with its value behind a space or a =', (option) => {
    // ARRANGE
    const expected = [[option, 'id=A01']];

    // ACT
    const parsed = [[option, 'id=A01'], [`${option}=id=A01`]].map((words) => parseArgs(['refine', ...words]));

    // ASSERT
    expect(parsed.map(({ promptfooOptions }) => promptfooOptions)).toEqual([expected, expected]);
  });

  it('takes --filter-metadata more than once and keeps the order of the call', () => {
    // ARRANGE
    const expected = [
      ['--filter-metadata', 'suite=a'],
      ['--repeat', '2'],
      ['--filter-metadata', 'id=A01'],
    ];

    // ACT
    const parsed = parseArgs(['refine', '--filter-metadata', 'suite=a', '--repeat', '2', '--filter-metadata=id=A01']);

    // ASSERT
    expect(parsed.promptfooOptions).toEqual(expected);
  });

  it('takes a value that starts with -- behind a =', () => {
    // ARRANGE
    const expected = [['--filter-pattern', '--share']];

    // ACT
    const parsed = parseArgs(['refine', '--filter-pattern=--share']);

    // ASSERT
    expect(parsed.promptfooOptions).toEqual(expected);
  });

  it('accepts --ref=value', () => {
    // ARRANGE
    const expected = 'abc123';

    // ACT
    const parsed = parseArgs(['refine', '--ref=abc123']);

    // ASSERT
    expect(parsed.ref).toBe(expected);
  });
});
