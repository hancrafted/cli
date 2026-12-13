import { describe, expect, it } from 'vitest';
import { parseArgs, resultsFolder } from './cli-args.pure.ts';

describe('success cases', () => {
  it('takes the skill first and defaults the ref to HEAD', () => {
    // ARRANGE
    const expected = { skill: 'refine', ref: 'HEAD', regrade: false, passthrough: [] };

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
      passthrough: ['-j', '2', '--filter-pattern', 'a'],
    };

    // ACT
    const parsed = parseArgs(['refine', '-j', '2', '--regrade', '--filter-pattern', 'a']);

    // ASSERT
    expect(parsed).toEqual(expected);
  });

  it('names the folder <timestamp>-<run id> under the skill results/', () => {
    // ARRANGE
    const date = new Date('2026-12-09T10:11:12.345Z');
    const expected = '/repo/evals/skills/refine/results/2026-12-09T10-11-12Z-ab12cd34';

    // ACT
    const folder = resultsFolder('/repo/evals/skills/refine', date, 'ab12cd34');

    // ASSERT
    expect(folder).toBe(expected);
  });
});

describe('failure cases', () => {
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
