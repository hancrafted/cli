import type { LeaseId } from '@hancrafted/kernel';

export const INHERITED_LEASE_VARIABLE = 'HANCRAFTED_LEASE';

export interface InheritedLease {
  readonly id: LeaseId;
  readonly cpu: number;
}

const FORMAT = /^(.+):(\d+)$/;

export function parseInheritedLease(value: string | undefined): InheritedLease | undefined {
  const match = FORMAT.exec(value ?? '');
  if (match === null) return undefined;
  const cpu = Number(match[2]);
  return cpu > 0 ? { id: match[1] as LeaseId, cpu } : undefined;
}

export function formatInheritedLease({ id, cpu }: InheritedLease): string {
  return `${id}:${cpu}`;
}
