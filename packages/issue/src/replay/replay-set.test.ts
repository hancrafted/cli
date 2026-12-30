import { describe, expect, it } from 'vitest';
import { parseReplaySet } from './replay-set.pure.ts';
import { replaySet } from './testing/replay-set.pure.ts';

const entry = { case: 'case-02', script: 'a'.repeat(64), reason: 'the old code did it', by: 'maintainer' };

const problemsOf = (set: unknown, solved: unknown): readonly string[] => {
  const parsed = parseReplaySet({ set, solved });
  return parsed.kind === 'refused' ? parsed.problems : [];
};

const withCase = (changes: Readonly<Record<string, unknown>>) => {
  const { cases, ...set } = replaySet();
  return { ...set, cases: [{ ...cases[0], ...changes }] };
};

describe('success cases', () => {
  it('reads a set and an entry that has a case, the hash of a script, a reason and a name', () => {
    // ARRANGE
    const documents = { set: replaySet(), solved: [entry] };
    // ACT
    const actual = parseReplaySet(documents);
    // ASSERT
    expect(actual).toEqual({ kind: 'parsed', ...documents });
  });
});

describe('failure cases', () => {
  it.each([
    ['without a reason', { ...entry, reason: undefined }, 'already-solved.json[0].reason'],
    ['with a blank reason', { ...entry, reason: ' ' }, 'already-solved.json[0].reason'],
    ['without a name', { ...entry, by: undefined }, 'already-solved.json[0].by'],
    ['without the hash of a script', { ...entry, script: undefined }, 'already-solved.json[0].script'],
    ['with a short hash', { ...entry, script: 'aaaaaaaaaaaa' }, 'must be the hash of a script'],
    ['for an unknown case', { ...entry, case: 'case-09' }, 'already-solved.json: the set has no case "case-09"'],
  ])('refuses an entry %s', (_what, solved, expected) => {
    // ARRANGE
    const set = replaySet();
    // ACT
    const actual = problemsOf(set, [solved]);
    // ASSERT
    expect(actual).toEqual([expect.stringContaining(expected)]);
  });

  it.each([
    ['a commit that is not full', { before: 'abc1234' }, 'needs full commits'],
    ['a repository that leaves the folder of the clones', { repository: '../x' }, 'must be the name of a folder'],
    ['a repository without prepare commands', { repository: 'other' }, 'prepare has nothing for other'],
  ])('refuses a case with %s', (_what, changes, expected) => {
    // ARRANGE
    const set = withCase(changes);
    // ACT
    const actual = problemsOf(set, []);
    // ASSERT
    expect(actual).toContainEqual(expect.stringContaining(expected));
  });
});

describe('edge cases', () => {
  it('refuses two entries for one script of a case, and takes the same script for two cases', () => {
    // ARRANGE
    const set = replaySet();
    const other = { ...entry, case: 'case-01' };
    // ACT
    const actual = [problemsOf(set, [entry, { ...entry, by: 'another' }]), problemsOf(set, [entry, other])];
    // ASSERT
    expect(actual).toEqual([[`already-solved.json: case-02 has two entries for the script ${entry.script}`], []]);
  });

  it('refuses two cases with one name', () => {
    // ARRANGE
    const { cases, ...rest } = replaySet();
    const set = { ...rest, cases: [cases[0], cases[0]] };
    // ACT
    const actual = problemsOf(set, []);
    // ASSERT
    expect(actual).toEqual(['set.json: two cases are called case-01']);
  });
});
