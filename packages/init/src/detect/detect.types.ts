import type { Ports } from '@hancrafted/kernel';

export type DetectPorts = Pick<Ports, 'fs' | 'proc' | 'machine'>;
