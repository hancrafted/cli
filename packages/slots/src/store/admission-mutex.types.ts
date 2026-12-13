import type { Ports } from '@hancrafted/kernel';

export type MutexPorts = Pick<Ports, 'fs' | 'proc' | 'clock'>;
