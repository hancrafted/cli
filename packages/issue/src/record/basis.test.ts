import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import { basisOf } from './basis.pure.ts';

const config = configDocument() as unknown as TriageConfig;

const given = {
  hash: { sha256: (data: string | Uint8Array) => `hash of ${String(data)}` },
  config,
  skill: '# Triage',
  agent: 'copilot',
  model: 'one',
  effort: 'low',
};

const basis = basisOf(given, waitingTicket());

const comment = { author: 'octocat', writtenAt: '2026-12-03T00:00:00Z', text: 'It is urgent.' };

describe('success cases', () => {
  it('gives the same ticket on the same basis the same hashes', () => {
    // ARRANGE
    const ticket = waitingTicket();
    // ACT
    const actual = basisOf(given, ticket);
    // ASSERT
    expect(actual).toEqual(basis);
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
  ])('records another basis when the %s changed', (_name, change, ticket) => {
    // ARRANGE
    const changed = { ...given, ...change };
    // ACT
    const actual = basisOf(changed, waitingTicket(ticket));
    // ASSERT
    expect(actual).not.toEqual(basis);
  });
});

describe('edge cases', () => {
  it('has no hash of a ticket when none was read', () => {
    // ARRANGE
    const expected = null;
    // ACT
    const actual = basisOf(given, undefined);
    // ASSERT
    expect(actual.textHash).toBe(expected);
  });
});
