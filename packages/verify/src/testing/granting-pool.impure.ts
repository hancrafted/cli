import type { Lease, LeaseId, LeaseOwner, SlotPool, SlotRequest } from '@hancrafted/kernel';

export function grantingPool(): SlotPool & { readonly requests: SlotRequest[]; readonly owners: LeaseOwner[] } {
  const requests: SlotRequest[] = [];
  const owners: LeaseOwner[] = [];
  return {
    requests,
    owners,
    acquire: async (request, owner) => {
      requests.push(request);
      owners.push(owner);
      return { id: 'l' as LeaseId, cpu: 2, timeoutScale: 1, environment: {}, release: () => undefined } satisfies Lease;
    },
    snapshot: () => ({ bounded: true, capacity: 4, holders: [], waiting: [] }),
  };
}
