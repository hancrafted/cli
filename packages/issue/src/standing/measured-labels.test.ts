import { describe, expect, it } from 'vitest';
import type { Scored } from '../score/tally.types.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import { scoreText, SET_TEXT } from '../fixtures/standing-fixtures.pure.ts';
import { messageWithoutTicket } from '../triage/message.pure.ts';
import { measuredLabels } from './measured-labels.pure.ts';

type Fields = Parameters<typeof scoreText>[0]['fields'];

const config = configDocument();

const HASH = { sha256: (text: string) => `#${text.length}` };

const SKILLS = {
  triage: HASH.sha256('# Triage'),
  sent: 'both skills',
  message: HASH.sha256(messageWithoutTicket('# Triage', config.fields as unknown as Fields)),
};

const SET = JSON.parse(SET_TEXT) as { cases: Scored['set']['cases']; keywords: object };

type Result = Scored['result'];

function scored(seed: { right?: boolean; changes?: Partial<Result> } = {}): Scored {
  const fields = config.fields as unknown as Fields;
  const result = JSON.parse(scoreText({ hash: HASH, fields, skill: '# Triage', right: seed.right })) as Result;
  return {
    set: { ...SET, bars: { type: 1 } } as unknown as Scored['set'],
    corrections: [],
    config: config as unknown as Scored['config'],
    result: { ...result, ...seed.changes },
    differs: [],
  };
}

describe('success cases', () => {
  it('gives the version, the set, the time and whether each bar was met', () => {
    // ARRANGE
    const given = scored();
    // ACT
    const actual = measuredLabels(given, SKILLS);
    // ASSERT
    expect(actual).toEqual({
      score: 'labels',
      version: {
        agent: 'copilot',
        model: 'm1',
        effort: null,
        skillHash: 'both skills',
        fieldsHash: given.result.hashes.config,
      },
      setHash: HASH.sha256(SET_TEXT),
      at: '2026-11-01T00:00:00Z',
      met: true,
      progress: 'type 1 of 1, needs 1',
    });
  });
});

describe('failure cases', () => {
  it.each<[string, Partial<Result>]>([
    ['a partial result', { complete: false }],
    ['a result that a stand-in gave', { standIn: true }],
    ['a result of a run that stopped', { results: {} }],
    ['a run of which no case is in the set of today', { selected: [] }],
  ])('earns nothing with %s', (_name, changes) => {
    // ARRANGE
    const given = scored({ changes });
    // ACT
    const actual = measuredLabels(given, SKILLS);
    // ASSERT
    expect(actual).toBeUndefined();
  });

  it('says that a score which missed its bar did not meet it', () => {
    // ARRANGE
    const given = scored({ right: false });
    // ACT
    const actual = measuredLabels(given, SKILLS);
    // ASSERT
    expect([actual?.met, actual?.progress]).toEqual([false, 'type 0 of 1, needs 1']);
  });
});

describe('edge cases', () => {
  it('did not meet a bar without a single judged field', () => {
    // ARRANGE
    const given = scored();
    const withoutBars = { ...given, set: { ...given.set, bars: {} } } as unknown as Scored;
    // ACT
    const actual = measuredLabels(withoutBars, SKILLS);
    // ASSERT
    expect(actual?.met ?? false).toBe(false);
  });

  it('says when the message was built in another way than today', () => {
    // ARRANGE
    const given = scored();
    // ACT
    const actual = measuredLabels(given, { ...SKILLS, message: 'another' });
    // ASSERT
    expect(actual?.notAsToday).toBe('message');
  });

  it('keeps the hash of another triage skill, so that it matches no run of today', () => {
    // ARRANGE
    const given = scored();
    // ACT
    const actual = measuredLabels(given, { ...SKILLS, triage: 'another' });
    // ASSERT
    expect(actual?.version.skillHash).toBe(given.result.hashes.skill);
  });
});
