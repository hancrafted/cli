import { describe, expect, it } from 'vitest';
import { parseArgs, resultsFolder } from './cli-args.pure.ts';

describe('parseArgs', () => {
  it('takes the skill first and defaults the ref to HEAD', () => {
    expect(parseArgs(['refine'])).toEqual({ skill: 'refine', ref: 'HEAD', regrade: false, passthrough: [] });
  });

  it('takes --ref and passes every other argument to promptfoo untouched', () => {
    expect(parseArgs(['refine', '--ref', 'main', '--filter-pattern', 'a', '-j', '2'])).toEqual({
      skill: 'refine',
      ref: 'main',
      regrade: false,
      passthrough: ['--filter-pattern', 'a', '-j', '2'],
    });
  });

  it('accepts --ref=value', () => {
    expect(parseArgs(['refine', '--ref=abc123']).ref).toBe('abc123');
  });

  it('takes --regrade anywhere after the skill, leaving the other arguments in order', () => {
    expect(parseArgs(['refine', '-j', '2', '--regrade', '--filter-pattern', 'a'])).toEqual({
      skill: 'refine',
      ref: 'HEAD',
      regrade: true,
      passthrough: ['-j', '2', '--filter-pattern', 'a'],
    });
  });

  it.each([[[]], [['--ref', 'main']], [['../x']]])('refuses %j, which names no skill', (argv) => {
    expect(() => parseArgs(argv)).toThrow(/usage/);
  });

  it.each([[['--ref', 'a', '--ref', 'b']], [['--ref=a', '--ref', 'b']]])('refuses a second --ref in %j', (others) => {
    expect(() => parseArgs(['refine', ...others])).toThrow('--ref takes one ref; run twice to compare refs');
  });

  it('refuses --ref without a value', () => {
    expect(() => parseArgs(['refine', '--ref'])).toThrow(/--ref/);
  });
});

describe('resultsFolder', () => {
  it('names the folder <timestamp>-<run id> under the skill results/', () => {
    const date = new Date('2026-12-09T10:11:12.345Z');

    expect(resultsFolder('/repo/evals/skills/refine', date, 'ab12cd34')).toBe(
      '/repo/evals/skills/refine/results/2026-12-09T10-11-12Z-ab12cd34',
    );
  });
});
