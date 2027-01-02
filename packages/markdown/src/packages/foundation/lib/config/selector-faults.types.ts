import type { ConfigKey } from '@hancrafted/kernel';

import type { KeyFault } from '../../../response-contract/lib/config-fault.types.ts';

export type WayOutOf = (token: string) => string | undefined;

export type ListCheck = (written: unknown, key: ConfigKey, wayOutOf?: WayOutOf) => readonly KeyFault[];

export type Axes = Readonly<Record<string, ListCheck>>;
