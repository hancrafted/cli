import { describe, expect, it } from 'vitest';
import { withChanges } from './closed-by-change.pure.ts';
import type { TicketEvent } from './tracker.types.ts';

const FIRST = '2026-12-30T10:00:00Z';

const SECOND = '2026-12-30T11:00:00Z';

const closed = (time: string): TicketEvent => ({
  ...{ kind: 'closed', at: Date.parse(time), actor: 'maintainer', reason: 'completed' },
});

const REOPENED: TicketEvent = { kind: 'reopened', at: Date.parse('2026-12-30T10:30:00Z'), actor: 'maintainer' };

const answer = (closings: readonly unknown[], pulls: readonly unknown[] = []) => ({
  data: {
    repository: { issue: { timelineItems: { nodes: closings }, closedByPullRequestsReferences: { nodes: pulls } } },
  },
});

const PULL = { __typename: 'PullRequest', number: 51, mergedAt: FIRST };

const nameOf = ({ change }: TicketEvent): string | undefined => change?.name;

describe('success cases', () => {
  it('names what closed the ticket for each closing on its own', () => {
    // ARRANGE
    const events = [closed(FIRST), REOPENED, closed(SECOND)];
    const commit = { __typename: 'Commit', oid: 'c0ffee1234567' };
    const document = answer([
      { createdAt: FIRST, closer: PULL },
      { createdAt: SECOND, closer: commit },
    ]);
    // ACT
    const actual = withChanges(events, document);
    // ASSERT
    expect(actual.map(nameOf)).toEqual(['pull request 51', undefined, 'commit c0ffee1']);
  });

  it('names the linked pull request that was merged last before a closing by hand', () => {
    // ARRANGE
    const pulls = [
      { number: 1, mergedAt: '2026-12-30T08:00:00Z' },
      { number: 2, mergedAt: '2026-12-30T09:00:00Z' },
      { number: 3, mergedAt: null },
      { number: 4, mergedAt: SECOND },
    ];
    // ACT
    const actual = withChanges([closed(FIRST)], answer([{ createdAt: FIRST, closer: null }], pulls));
    // ASSERT
    expect(actual[0]?.change).toEqual({ name: 'pull request 2', at: Date.parse('2026-12-30T09:00:00Z') });
  });
});

describe('failure cases', () => {
  it.each([
    ['no object', 'nothing', 'it is no object'],
    ['an answer without a ticket', { data: { repository: { issue: null } } }, 'answer.data.repository.issue'],
    ['a pull request without a number', answer([], [{ mergedAt: FIRST }]), 'number'],
  ])('refuses %s', (_name, document, problem) => {
    // ARRANGE
    const events = [closed(FIRST)];
    // ACT
    const actual = () => withChanges(events, document);
    // ASSERT
    expect(actual).toThrow(problem);
  });
});

describe('edge cases', () => {
  it.each([
    ['a linked pull request that is not merged', answer([{ createdAt: FIRST }], [{ number: 3, mergedAt: null }])],
    ['the change of another closing', answer([{ createdAt: SECOND, closer: PULL }])],
  ])('names nothing for %s', (_name, document) => {
    // ARRANGE
    const events = [closed(FIRST)];
    // ACT
    const actual = withChanges(events, document);
    // ASSERT
    expect(actual).toEqual(events);
  });
});
