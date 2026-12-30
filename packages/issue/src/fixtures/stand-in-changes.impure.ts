import type { Change, Happening, StandInState, StandInTicket } from './stand-in-github.types.ts';

export const ME = 'maintainer';

export const secondOf = (time: number): string => new Date(time).toISOString().replace(/\.\d+Z$/, 'Z');

export function happenedOn(
  this: StandInState,
  on: StandInTicket,
  { event, name, reason, actor = ME }: Happening,
): void {
  const list = this.events.get(on.number) ?? [];
  on.updatedAt = secondOf(this.clock());
  const label = name === undefined ? {} : { label: { name } };
  const by = { actor: { login: actor }, created_at: on.updatedAt };
  this.events.set(on.number, [...list, { event, ...by, state_reason: reason ?? null, ...label }]);
}

export function relabelled(state: StandInState, found: StandInTicket, { add, remove }: Change): void {
  for (const name of add) if (!found.labels.includes(name)) state.happened(found, { event: 'labeled', name });
  for (const name of remove) if (found.labels.includes(name)) state.happened(found, { event: 'unlabeled', name });
  found.labels = [...new Set([...found.labels, ...add])].filter((name) => !remove.includes(name));
}

interface Closing {
  readonly reason: string;
  readonly by?: string;
}

export function shutAs(state: StandInState, found: StandInTicket, { reason, by }: Closing): void {
  const named = reason.replace(' ', '_');
  found.open = false;
  found.stateReason = named.toUpperCase();
  state.happened(found, { event: 'closed', reason: named === 'completed' ? undefined : named, actor: by });
  found.closedAt = found.updatedAt;
}

export function maintainerOf(state: StandInState, found: (number: number) => StandInTicket) {
  return {
    reopen(number: number): void {
      Object.assign(found(number), { open: true, stateReason: '', closedAt: null });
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
  };
}
