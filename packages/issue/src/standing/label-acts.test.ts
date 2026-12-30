import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { day, verdict } from '../fixtures/ledger-fixtures.pure.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { withLabelActs } from './label-acts.pure.ts';

const config = configDocument() as unknown as TriageConfig;

const event = (number: number, kind: TicketEvent['kind'], label?: string): TicketEvent => ({
  ...{ kind, at: Date.parse(day(number)) },
  ...(label === undefined ? {} : { label }),
});

const actedAt = (part: string, events: readonly TicketEvent[], changes = {}) =>
  withLabelActs(config, [verdict(1, 'confirmed', { part, ...changes })], events).map((each) => each.actedAt);

describe('success cases', () => {
  it('gives a field part the time of the newest change of one of its labels', () => {
    // ARRANGE
    const events = [
      event(3, 'labeled', 'bug'),
      event(5, 'unlabeled', 'domain:slots'),
      event(7, 'labeled', 'performance'),
    ];
    // ACT
    const actual = ['labels', 'concern'].map((part) => actedAt(part, events));
    // ASSERT
    expect(actual).toEqual([[Date.parse(day(5))], [Date.parse(day(7))]]);
  });
});

describe('failure cases', () => {
  it('knows no time when no event changed a label of the part', () => {
    // ARRANGE
    const events = [event(3, 'closed'), event(4, 'labeled', 'needs-refinement')];
    // ACT
    const actual = actedAt('labels', events);
    // ASSERT
    expect(actual).toEqual([undefined]);
  });
});

describe('edge cases', () => {
  it('keeps the time that a move already has', () => {
    // ARRANGE
    const events = [event(3, 'labeled', 'bug')];
    // ACT
    const actual = actedAt('closing', events, { actedAt: 7 });
    // ASSERT
    expect(actual).toEqual([7]);
  });
});
