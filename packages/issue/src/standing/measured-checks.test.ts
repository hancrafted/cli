import { describe, expect, it } from 'vitest';
import type { ReplayScored } from '../replay/bars.types.ts';
import type { ReplayResult } from '../replay/replay-result.types.ts';
import { replaySet } from '../replay/testing/replay-set.pure.ts';
import { measuredChecks } from './measured-checks.pure.ts';

const HASHES = { set: 'set', config: 'fields', skill: 'both skills', message: 'message' };

const graded = (result: 'holds' | 'does not hold') => ({ result, exitCode: 10, output: '', reasons: [] });

const RIGHT = { old: graded('does not hold'), new: graded('holds') };

const proposed = (check: object) => ({
  agent: {
    kind: 'proposed',
    proposal: { fields: {} },
    evidence: { check: { script: 'exit 10', covers: 'c' } },
    check,
  },
});

function scored(changes: Partial<ReplayResult> = {}, first: object = RIGHT): ReplayScored {
  const selected = ['case-01/old-1', 'case-01/old-2', 'case-01/old-3', 'case-01/new', 'case-02/old', 'case-02/new'];
  const results = Object.fromEntries(selected.map((id, index) => [id, proposed(index === 0 ? first : RIGHT)]));
  const result = {
    ...{ at: '2026-11-01T00:00:00Z', hancrafted: '0.0.0', hashes: HASHES, agent: 'copilot', standIn: false },
    ...{ model: 'm1', effort: null, selected, notSelected: [], complete: true, results },
    ...changes,
  } as unknown as ReplayResult;
  const names = { homes: [], host: '', user: '' };
  return { set: replaySet(), solved: [], result, differs: [], hashOf: (script) => script, names };
}

describe('success cases', () => {
  it('gives the version, the set, the time and both bars', () => {
    // ARRANGE
    const given = scored();
    // ACT
    const actual = measuredChecks(given, 'message');
    // ASSERT
    expect(actual).toEqual({
      score: 'checks',
      version: { agent: 'copilot', model: 'm1', effort: null, skillHash: 'both skills', fieldsHash: 'fields' },
      setHash: 'set',
      at: '2026-11-01T00:00:00Z',
      met: true,
      progress: '1 of 1 bugs with 3 of 3 checks right, needs 1; 0 of 4 scripts hold on the old code, at most 0',
    });
  });
});

describe('failure cases', () => {
  it.each<[string, Partial<ReplayResult>]>([
    ['a result that is not whole', { complete: false }],
    ['a result that a stand-in gave', { standIn: true }],
    ['a result of --bugs or --only', { notSelected: ['case-02'] }],
    ['a result that selected not each run of the set', { selected: ['case-01/old-1'] }],
    ['a result without a model', { model: null }],
    ['a result of a model without a full name', { model: 'opus' }],
    ['a result with a run without an answer', { results: {} }],
  ])('counts nothing of %s', (_name, changes) => {
    // ARRANGE
    const given = scored(changes);
    // ACT
    const actual = measuredChecks(given, 'message');
    // ASSERT
    expect(actual).toBeUndefined();
  });

  it.each([
    ['a check of a bug is wrong', { old: graded('does not hold'), new: graded('does not hold') }, /^0 of 1 bugs/],
    ['a script holds on the old code', { old: graded('holds'), new: graded('holds') }, /; 1 of 4 scripts hold/],
  ])('did not meet the bars when %s', (_name, first, progress) => {
    // ARRANGE
    const given = scored({}, first);
    // ACT
    const actual = measuredChecks(given, 'message');
    // ASSERT
    expect(actual).toMatchObject({ met: false, progress: expect.stringMatching(progress) });
  });
});

describe('edge cases', () => {
  it('says when the message was built in another way than today', () => {
    // ARRANGE
    const given = scored();
    // ACT
    const actual = measuredChecks(given, 'another');
    // ASSERT
    expect(actual?.notAsToday).toBe('message');
  });
});
