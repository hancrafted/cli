import type { LabelChange, Happening, StandInCloser, StandInState, StandInTicket } from './stand-in-github.types.ts';

export const ME = 'maintainer';

export const isoSecondOf = (time: number): string => new Date(time).toISOString().replace(/\.\d+Z$/, 'Z');

const LAG_OF_A_CLOSING = 2000;

const timeOf = (event: object | undefined): number =>
  event !== undefined && 'created_at' in event ? Date.parse(String(event.created_at)) : 0;

export function happenedOn(
  this: StandInState,
  on: StandInTicket,
  { event, name, reason, actor = ME }: Happening,
): void {
  const list = this.events.get(on.number) ?? [];
  const now = this.clock();
  on.updatedAt = isoSecondOf(now);
  const shownAt = Math.max(event === 'closed' ? now + LAG_OF_A_CLOSING : now, timeOf(list.at(-1)));
  const label = name === undefined ? {} : { label: { name } };
  const by = { actor: { login: actor }, created_at: isoSecondOf(shownAt) };
  this.events.set(on.number, [...list, { event, ...by, state_reason: reason ?? null, ...label }]);
}

export function relabelled(state: StandInState, found: StandInTicket, { add, remove }: LabelChange): void {
  for (const name of remove) if (found.labels.includes(name)) state.happened(found, { event: 'unlabeled', name });
  for (const name of add) if (!found.labels.includes(name)) state.happened(found, { event: 'labeled', name });
  found.labels = [...new Set([...found.labels, ...add])].filter((name) => !remove.includes(name));
}

interface Closing {
  readonly reason: string;
  readonly by?: string;
  readonly closer?: StandInCloser;
}

export function shutAs(state: StandInState, found: StandInTicket, { reason, by, closer }: Closing): void {
  const named = reason.replace(' ', '_');
  found.open = false;
  found.stateReason = named.toUpperCase();
  state.happened(found, { event: 'closed', reason: named === 'completed' ? undefined : named, actor: by });
  found.closedAt = found.updatedAt;
  const createdAt = isoSecondOf(timeOf(state.events.get(found.number)?.at(-1)));
  state.closings.push({ ticket: found.number, createdAt, closer: closer ?? null });
}

export function maintainerOf(state: StandInState, found: (number: number) => StandInTicket) {
  return {
    reopen(number: number): void {
      Object.assign(found(number), { open: true, stateReason: 'REOPENED', closedAt: null });
      state.happened(found(number), { event: 'reopened' });
    },
    relabel(number: number, { add, remove }: { readonly add?: string; readonly remove?: string }): void {
      relabelled(state, found(number), {
        add: add === undefined ? [] : [add],
        remove: remove === undefined ? [] : [remove],
      });
    },
    shut(number: number, reason: 'completed' | 'not planned' | 'duplicate', by?: string): void {
      shutAs(state, found(number), { reason, by });
    },
    merge(number: number, pull: number, { closes }: { readonly closes: boolean }): void {
      const mergedAt = isoSecondOf(state.clock());
      state.links.push({ ticket: number, number: pull, mergedAt });
      const closer: StandInCloser = { __typename: 'PullRequest', number: pull, mergedAt };
      if (closes) shutAs(state, found(number), { reason: 'completed', closer });
    },
    commit(number: number, oid: string): void {
      shutAs(state, found(number), { reason: 'completed', closer: { __typename: 'Commit', oid } });
    },
  };
}
