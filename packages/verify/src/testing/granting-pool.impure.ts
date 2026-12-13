import type { Lease, LeaseId, SlotPool, SlotRequest } from '@hancrafted/kernel';

export function grantingPool(): SlotPool & { readonly requests: SlotRequest[] } {
  const requests: SlotRequest[] = [];
  return {
    requests,
    acquire: async (request) => {
      requests.push(request);
      return { id: 'l' as LeaseId, cpu: 2, timeoutScale: 1, environment: {}, release: () => undefined } satisfies Lease;
    },
    snapshot: () => ({ bounded: true, capacity: 4, holders: [], waiting: [] }),
  };
}
