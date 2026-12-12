import type { ConfigFault } from '../../../response-contract/lib/config-fault.types.ts';
import { invalidValue } from './selector-faults.pure.ts';

export function intentFaults(carrier: Record<string, unknown>, at: string): readonly ConfigFault[] {
  if (!('intent' in carrier)) return [];
  const written = carrier.intent;
  if (written === '' || written === null) return [{ code: 'CONFIG_EMPTY_INTENT', location: `${at}.intent` }];
  return typeof written === 'string' ? [] : [invalidValue(`${at}.intent`)];
}
