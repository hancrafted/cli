import type { AbsolutePath, Machine } from '@hancrafted/kernel';
import type { JevAccess } from './classifier.types.ts';
import { JEV_KEYCHAIN_SERVICE, MISSING_KEY, requestyKey } from './requesty-key.pure.ts';

interface Source {
  readonly machine: Pick<Machine, 'variables'>;
  readonly jev: Pick<JevAccess, 'savedPassword'>;
}

export async function jevKey({ machine, jev }: Source, cwd: AbsolutePath): Promise<string> {
  const key = requestyKey(machine.variables) ?? (await jev.savedPassword({ service: JEV_KEYCHAIN_SERVICE, cwd }));
  if (key === undefined) throw new Error(MISSING_KEY);
  return key;
}
