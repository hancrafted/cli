import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import type { Judged } from '../record/field-evidence.types.ts';
import type { TicketEvent } from '../ticket/tracker.types.ts';
import { moveVerdict } from './move-verdict.pure.ts';
import type { MoveMade } from './move.types.ts';

const AT = '2026-12-30T10:00:00Z';

const config = evidenceDocument(configDocument()) as unknown as TriageConfig;

const DONE: MoveMade = { to: 'done', when: 'solved', at: AT, seenAt: AT, made: 'unknown' };

const READY: MoveMade = { ...DONE, to: 'ready-for-agent', when: 'ready' };

const decisionOf = (state: string, move?: MoveMade): Judged =>
  ({ id: 'one', ticket: '12', time: AT, finding: { state }, written: { move } }) as unknown as Judged;

const event = (kind: TicketEvent['kind'], more: Partial<TicketEvent> = {}): TicketEvent => ({
  ...{ kind, at: Date.parse(AT) + 60_000, actor: 'maintainer' },
  ...more,
});

const LABELLED = event('labeled', { label: 'ready-for-agent' });

const open = { ...waitingTicket(), labels: ['ready-for-agent'] };

const closedAs = (reason: string) => ({ ...open, open: false, closedAs: reason });

describe('success cases', () => {
  it('confirms a proposed ready that the Maintainer followed, also when it was built since', () => {
    // ARRANGE
    const given = { config, decision: decisionOf('ready-for-agent'), events: [LABELLED], moves: [] };
    // ACT
    const actual = [open, closedAs('completed')].map((ticket) => moveVerdict({ ...given, ticket }));
    // ASSERT
    expect(actual).toEqual(['confirmed', 'confirmed']);
  });
});

describe('failure cases', () => {
  it('overrules a proposed ready of a ticket that was closed without it, or as not planned with it', () => {
    // ARRANGE
    const given = { config, decision: decisionOf('ready-for-agent'), events: [], moves: [] };
    const without = { ...closedAs('completed'), labels: [] };
    // ACT
    const actual = [without, closedAs('not planned')].map((ticket) => moveVerdict({ ...given, ticket }));
    // ASSERT
    expect(actual).toEqual(['overruled', 'overruled']);
  });
});

describe('edge cases', () => {
  it.each([
    ['of unknown end that GitHub does not show', DONE],
    ['that is made by half', { ...READY, made: 'half' as const }],
  ])('makes no claim about an own move %s', (_name, move) => {
    // ARRANGE
    const decision = decisionOf(move.to, move);
    const events = move.made === 'half' ? [LABELLED] : [];
    // ACT
    const actual = moveVerdict({ config, decision, ticket: open, events, moves: [] });
    // ASSERT
    expect(actual).toBe('unknown');
  });
});
