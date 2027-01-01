import type { AbsolutePath, CallPlace, NamedPlaces } from '@hancrafted/kernel';

export const placeAt = (cwd: AbsolutePath, named: NamedPlaces = {}): CallPlace => ({ cwd, root: cwd, named });
