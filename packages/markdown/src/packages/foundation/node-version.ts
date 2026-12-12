// The runtime's own version, the one ambient value `route` compares against the supported range.
//
// A platform read, so it sits behind the gate like every other: the caller never names `process`.

import { hostNodeVersion } from './lib/platform/node-host.impure.ts';

/** The running Node version, e.g. `26.13.1`. */
export function nodeVersion(): string {
  return hostNodeVersion();
}
