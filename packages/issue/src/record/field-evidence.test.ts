import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import type { Proposal } from '../triage/proposal.types.ts';
import { fieldEvidence } from './field-evidence.pure.ts';
import type { History } from './field-evidence.types.ts';

const proposing = (...concern: readonly string[]): Proposal => ({
  fields: { concern: concern.map((value) => ({ value, reason: 'r', quote: 'q' })) },
});

const goneOf = (changes: Partial<History>): readonly string[] => {
  const config = configDocument() as unknown as TriageConfig;
  const field = config.fields.concern;
  if (field === undefined) throw new Error('the config has no field concern');
  const history: History = {
    ...{ config, ticket: waitingTicket(), earlier: [], movedByTriage: false },
    set: [{ at: 1, labels: ['security'], certain: true }],
    current: { at: 3, proposal: proposing('performance') },
    ...changes,
  };
  return fieldEvidence(history, { name: 'concern', field }).gone;
};

describe('success cases', () => {
  it('counts a label of an earlier run that is gone against a decision that proposes another one', () => {
    // ARRANGE
    const changes = {};
    // ACT
    const actual = goneOf(changes);
    // ASSERT
    expect(actual).toEqual(['security']);
  });

  it('counts it no more once an earlier decision proposed no value, as the Maintainer left it', () => {
    // ARRANGE
    const changes = { earlier: [{ at: 2, proposal: proposing() }] };
    // ACT
    const actual = goneOf(changes);
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it('counts a label as gone that a later run set again, although the ticket carries it', () => {
    // ARRANGE
    const set = [
      { at: 3, labels: ['security'], certain: true },
      { at: 4, labels: ['security'], certain: true },
    ];
    const current = { at: 3, proposal: proposing('security') };
    const ticket = waitingTicket({ labels: ['needs-triage', 'security'] });
    // ACT
    const actual = goneOf({ set, current, ticket });
    // ASSERT
    expect(actual).toEqual(['security']);
  });

  it('takes an earlier decision that does not know the field for no agreement', () => {
    // ARRANGE
    const changes = { earlier: [{ at: 2, proposal: { fields: {} } }] };
    // ACT
    const actual = goneOf(changes);
    // ASSERT
    expect(actual).toEqual(['security']);
  });
});

describe('edge cases', () => {
  it('counts no label against a decision that was set after it', () => {
    // ARRANGE
    const changes = { set: [{ at: 4, labels: ['security'], certain: true }] };
    // ACT
    const actual = goneOf(changes);
    // ASSERT
    expect(actual).toEqual([]);
  });
});
