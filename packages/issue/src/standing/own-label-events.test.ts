import { describe, expect, it } from 'vitest';
import type { Decision, Records } from '../record/decision.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { ownLabelEvents } from './own-label-events.pure.ts';

const at = (second: number): number => Date.parse('2026-12-30T10:00:00Z') + second * 1000;

const iso = (second: number): string => new Date(at(second)).toISOString();

const event = (second: number, kind: TicketEvent['kind'], label: string): TicketEvent => ({
  ...{ kind, label, at: at(second) },
});

const written = (labels: readonly string[] | 'unknown', ticket = '12'): Records => ({
  decisions: [{ id: 'a', ticket, time: iso(20), written: { labels } } as unknown as Decision],
  intents: [10.4, 15].map((second) => ({ id: 'a', ticket, time: iso(second), labels: ['bug'] })),
  unreadable: [],
});

const OWN = event(10, 'labeled', 'Bug');

const found = (records: Records, events: readonly TicketEvent[]) => [...ownLabelEvents(records, '12', events)];

describe('success cases', () => {
  it('finds the event of a label that a run of triage set, by its times and without regard to case', () => {
    // ARRANGE
    const events = [event(10, 'labeled', 'feature'), OWN, event(12, 'unlabeled', 'bug')];
    // ACT
    const actual = found(written(['bug']), events);
    // ASSERT
    expect(actual).toEqual([OWN]);
  });
});

describe('failure cases', () => {
  const NOT_SURE: readonly (readonly [string, Records])[] = [
    ['nobody knows whether the run set the label', written('unknown')],
    ['the run set no label', written([])],
    ['the run triaged another ticket', written(['bug'], '13')],
    ['the note before the write is missing', { ...written(['bug']), intents: [] }],
    ['the run recorded no decision', { ...written(['bug']), decisions: [] }],
  ];

  it.each(NOT_SURE)('takes the event for one of a person when %s', (_why, records) => {
    // ARRANGE
    const events = [OWN];
    // ACT
    const actual = found(records, events);
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('edge cases', () => {
  it('takes only the first event in the time of the run, and none before or after it', () => {
    // ARRANGE
    const events = [9, 11, 13, 23].map((second) => event(second, 'labeled', 'bug'));
    // ACT
    const actual = found(written(['bug']), events);
    // ASSERT
    expect(actual).toEqual([events[1]]);
  });
});
