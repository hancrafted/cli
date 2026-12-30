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
  withLabelActs(config, [verdict(1, 'confirmed', { part, ...changes })], {
    events,
    own: new Set(),
    whileWaiting: [],
  }).map((each) => each.actedAt);

const SET_BY_TRIAGE = event(7, 'labeled', 'bug');

const REMOVED = event(5, 'unlabeled', 'bug');

const overruled = (names: readonly string[], time = day(6)) =>
  verdict(1, 'overruled', {
    ...{ part: 'labels', time },
    fields: Object.fromEntries(names.map((name) => [name, 'overruled'])),
  });

interface Overruled {
  readonly events: readonly TicketEvent[];
  readonly whileWaiting: readonly string[];
  readonly fields?: readonly string[];
  readonly time?: string;
}

const overruledOn = ({ events, whileWaiting, fields = ['type'], time }: Overruled) =>
  withLabelActs(config, [overruled(fields, time)], {
    ...{ events, own: new Set([SET_BY_TRIAGE]) },
    whileWaiting: whileWaiting.length === 0 ? [] : [overruled(whileWaiting)],
  })[0]?.actedAt;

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

  it('gives a decision that labels overruled the time of the newest change by a person', () => {
    // ARRANGE
    const events = [REMOVED, SET_BY_TRIAGE];
    // ACT
    const actual = overruledOn({ events, whileWaiting: ['type'] });
    // ASSERT
    expect(actual).toBe(REMOVED.at);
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

  it('loses no change that a person made after triage set the label', () => {
    // ARRANGE
    const again = event(9, 'labeled', 'bug');
    // ACT
    const actual = overruledOn({ events: [REMOVED, SET_BY_TRIAGE, again], whileWaiting: ['type'] });
    // ASSERT
    expect(actual).toBe(again.at);
  });

  it.each([
    ['only because the ticket left', { whileWaiting: [] }],
    ['in one field by labels and in another because the ticket left', { fields: ['type', 'domain'] }],
    ['by labels of which triage set all', { events: [SET_BY_TRIAGE] }],
    ['by a label from before it, when it set the label itself', { time: day(8) }],
  ])('keeps the time of the label of triage for a decision that was overruled %s', (_how, changes) => {
    // ARRANGE
    const given = { events: [REMOVED, SET_BY_TRIAGE], whileWaiting: ['type'], ...changes };
    // ACT
    const actual = overruledOn(given);
    // ASSERT
    expect(actual).toBe(SET_BY_TRIAGE.at);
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
