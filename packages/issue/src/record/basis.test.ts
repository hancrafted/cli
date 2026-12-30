import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import { basisOf, triagedBefore } from './basis.pure.ts';
import type { Decision } from './decision.types.ts';

const config = configDocument() as unknown as TriageConfig;

const given = {
  hash: { sha256: (data: string | Uint8Array) => `hash of ${String(data)}` },
  config,
  skill: '# Triage',
  agent: 'copilot',
  model: 'one',
  effort: 'low',
};

const decision: Decision = {
  ...basisOf(given, waitingTicket()),
  id: 'first',
  time: '2026-12-30T10:00:00.000Z',
  ticket: '12',
  kind: 'triaged',
  write: true,
  steps: {},
  reasons: [],
  refusedConnections: [],
  leftOutComments: 0,
  written: { labels: [] },
  milliseconds: 0,
};

const wanted = { ...basisOf(given, waitingTicket()), ticket: '12', write: true };

const comment = { author: 'octocat', writtenAt: '2026-12-03T00:00:00Z', text: 'It is urgent.' };

describe('success cases', () => {
  it('finds the triage of the same ticket on the same basis', () => {
    // ARRANGE
    const decisions = [decision];
    // ACT
    const actual = triagedBefore(decisions, wanted);
    // ASSERT
    expect(actual).toBe(true);
  });
});

describe('failure cases', () => {
  it.each<readonly [string, Partial<typeof given>, Parameters<typeof waitingTicket>[0]]>([
    ['agent', { agent: 'claude' }, {}],
    ['model', { model: 'two' }, {}],
    ['effort', { effort: 'high' }, {}],
    ['skill', { skill: '# Other' }, {}],
    ['config', { config: { ...config, writes: { ...config.writes, comment: false } } }, {}],
    ['title', {}, { title: 'other' }],
    ['body', {}, { body: 'other' }],
    ['comments', {}, { comments: [...waitingTicket().comments, comment] }],
  ])('finds none when the %s changed', (_name, change, ticket) => {
    // ARRANGE
    const changed = { ...wanted, ...basisOf({ ...given, ...change }, waitingTicket(ticket)) };
    // ACT
    const actual = triagedBefore([decision], changed);
    // ASSERT
    expect(actual).toBe(false);
  });

  it.each<readonly [string, Partial<Decision>]>([
    ['of another ticket', { ticket: '13' }],
    ['that failed', { kind: 'failed' }],
    ['that wrote nothing, for a run that writes', { write: false }],
  ])('takes no decision %s for a triage of the ticket', (_name, change) => {
    // ARRANGE
    const decisions = [{ ...decision, ...change }];
    // ACT
    const actual = triagedBefore(decisions, wanted);
    // ASSERT
    expect(actual).toBe(false);
  });
});

describe('edge cases', () => {
  it('takes a triage that wrote for one without writes too', () => {
    // ARRANGE
    const reading = { ...wanted, write: false };
    // ACT
    const actual = triagedBefore([decision], reading);
    // ASSERT
    expect(actual).toBe(true);
  });
});
