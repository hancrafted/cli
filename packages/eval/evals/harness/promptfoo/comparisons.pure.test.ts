import { describe, expect, it } from 'vitest';
import type { SkillCollection } from '../skill-install.types.ts';
import { comparisonsOf } from './comparisons.pure.ts';

const collection = (...except: string[]): SkillCollection => ({ kind: 'collection', folder: 'skills/p', except });
const principle = { label: 'with', skills: collection('other') };
const baseline = { label: 'without', baselineFor: 'with', skills: collection('other', 'one') };

describe('success cases', () => {
  it('names the skill the baseline leaves out beyond what its partner leaves out', () => {
    // ARRANGE
    const expected = {
      comparisons: [{ principle: 'with', baseline: 'without', skills: ['one'] }],
      withPrinciple: ['with'],
    };

    // ACT
    const compared = comparisonsOf([principle, baseline]);

    // ASSERT
    expect(compared).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['names no provider', [principle, { ...baseline, baselineFor: 'typo' }]],
    ['is a baseline itself', [principle, baseline, { ...baseline, label: 'second', baselineFor: 'without' }]],
    ['needs a label on the baseline', [principle, { ...baseline, label: undefined }]],
    ['same from folder', [{ label: 'with' }, baseline]],
    ['leaves out no skill', [principle, { ...baseline, skills: collection('other') }]],
    ['has one baseline', [principle, baseline, { ...baseline, label: 'second' }]],
    ['label on every provider', [principle, baseline, { skills: collection() }]],
  ])('refuses a config whose baselineFor %s', (refusal, providers) => {
    // ARRANGE
    const config = providers;

    // ACT
    const read = () => comparisonsOf(config);

    // ASSERT
    expect(read).toThrow(refusal);
  });
});

describe('edge cases', () => {
  it('compares nothing, and asks no label, in a config without a baseline', () => {
    // ARRANGE
    const unlabelled = [{}, {}];

    // ACT
    const compared = comparisonsOf(unlabelled);

    // ASSERT
    expect(compared).toEqual({ comparisons: [], withPrinciple: [] });
  });
});
