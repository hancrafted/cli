import type { Change, StandInState, StandInTicket } from './stand-in-github.types.ts';

export function relabelled(state: StandInState, found: StandInTicket, { add, remove }: Change): void {
  for (const name of add) if (!found.labels.includes(name)) state.happened(found, { event: 'labeled', name });
  for (const name of remove) if (found.labels.includes(name)) state.happened(found, { event: 'unlabeled', name });
  found.labels = [...new Set([...found.labels, ...add])].filter((name) => !remove.includes(name));
}

export function maintainerOf(state: StandInState, found: (number: number) => StandInTicket) {
  return {
    reopen(number: number): void {
      found(number).open = true;
      state.happened(found(number), { event: 'reopened' });
    },
    relabel(number: number, { add, remove }: { readonly add?: string; readonly remove?: string }): void {
      relabelled(state, found(number), {
        add: add === undefined ? [] : [add],
        remove: remove === undefined ? [] : [remove],
      });
    },
    shut(number: number, reason: 'completed' | 'not planned'): void {
      found(number).open = false;
      state.happened(found(number), { event: 'closed', reason: reason.replace(' ', '_') });
    },
  };
}
