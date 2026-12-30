import { describe, expect, it } from 'vitest';
import { resultFrom } from './result.pure.ts';

const proposed = {
  kind: 'proposed',
  proposal: { fields: { type: [{ value: 'bug', reason: 'r', quote: 'q' }] } },
  milliseconds: 1,
  usage: { inputTokens: 1 },
};

const failed = { kind: 'run-failed', problems: ['no quota'] };

const result = () => ({
  at: '2026-12-30T10:00:00.000Z',
  hancrafted: '1.2.3',
  hashes: { set: 'a', config: 'b', skill: 'c', message: 'd' },
  agent: 'copilot',
  standIn: false,
  model: 'm',
  effort: null,
  codeAt: 'abcdef1',
  selected: ['case-01'],
  complete: true,
  results: { 'case-01': { agent: proposed, earlier: [failed] } },
  jev: {
    at: 'now',
    model: 'j',
    config: 'b',
    answers: { 'case-01': { kind: 'answered', labels: { type: ['bug'] }, milliseconds: 1 } },
  },
});

const withRun = (agent: object) => ({ ...result(), results: { 'case-01': { agent } } });

describe('success cases', () => {
  it('reads a result with every part', () => {
    // ARRANGE
    const document = result();
    // ACT
    const actual = resultFrom(document);
    // ASSERT
    expect(actual).toEqual(document);
  });
});

describe('failure cases', () => {
  it.each([
    ['no map', [], 'result: must be a map'],
    ['no model', { ...result(), model: null }, 'result.model: must be a text that is not empty'],
    ['no hash of the message', { ...result(), hashes: { set: 'a', config: 'b', skill: 'c' } }, 'result.hashes.message'],
    ['an unknown agent', { ...result(), agent: 'codex' }, 'result.agent: must be one of "copilot", "claude"'],
    ['no word about a stand-in', { ...result(), standIn: undefined }, 'result.standIn: must be true or false'],
    ['an unknown kind of a run', withRun({ ...failed, kind: 'lost' }), 'case-01.agent.kind: must be one of'],
    ['a proposal that is missing', withRun({ kind: 'proposed' }), 'case-01.agent: a run of the kind "proposed" needs'],
    ['a failure without a problem', withRun({ kind: 'refused' }), 'case-01.agent: a run of the kind "refused" needs'],
    [
      'a usage that is no number',
      withRun({ ...proposed, usage: { inputTokens: '1' } }),
      'usage.inputTokens: must be a',
    ],
    ['a time that is no number', withRun({ ...proposed, milliseconds: '1' }), 'milliseconds: must be a number'],
  ])('refuses %s', (_what, document, problem) => {
    // ARRANGE
    const given = document;
    // ACT
    const actual = () => resultFrom(given);
    // ASSERT
    expect(actual).toThrow(problem);
  });
});

describe('edge cases', () => {
  it('reads a run that was stopped before the first case ended', () => {
    // ARRANGE
    const { jev: _jev, ...document } = { ...result(), complete: false, results: {} };
    // ACT
    const actual = resultFrom(document);
    // ASSERT
    expect(actual).toEqual(document);
  });
});
