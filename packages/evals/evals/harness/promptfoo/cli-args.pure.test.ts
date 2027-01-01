import { describe, expect, it } from 'vitest';

import { parseArgs } from './cli-args.pure.ts';

describe('success cases', () => {
  it('takes the skill first and defaults the ref to HEAD', () => {
    // ARRANGE
    const expected = { skill: 'refine', ref: 'HEAD', regrade: false, traceContent: false, passthrough: [] };

    // ACT
    const parsed = parseArgs(['refine']);

    // ASSERT
    expect(parsed).toEqual(expected);
  });

  it('takes --ref and passes every other argument to promptfoo untouched', () => {
    // ARRANGE
    const expected = {
      skill: 'refine',
      ref: 'main',
      regrade: false,
      traceContent: false,
      passthrough: ['--filter-pattern', 'a', '-j', '2'],
    };

    // ACT
    const parsed = parseArgs(['refine', '--ref', 'main', '--filter-pattern', 'a', '-j', '2']);

    // ASSERT
    expect(parsed).toEqual(expected);
  });

  it('takes --regrade anywhere after the skill, leaving the other arguments in order', () => {
    // ARRANGE
    const expected = {
      skill: 'refine',
      ref: 'HEAD',
      regrade: true,
      traceContent: false,
      passthrough: ['-j', '2', '--filter-pattern', 'a'],
    };

    // ACT
    const parsed = parseArgs(['refine', '-j', '2', '--regrade', '--filter-pattern', 'a']);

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
      passthrough: ['-j', '2'],
    };

    // ACT
    const parsed = parseArgs(['refine', '-j', '--trace-content', '2']);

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
});

describe('edge cases', () => {
  it('accepts --ref=value', () => {
    // ARRANGE
    const expected = 'abc123';

    // ACT
    const parsed = parseArgs(['refine', '--ref=abc123']);

    // ASSERT
    expect(parsed.ref).toBe(expected);
  });
});
