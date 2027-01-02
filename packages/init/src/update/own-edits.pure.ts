import { CONFIG_FILE } from '../config/config-choices.pure.ts';
import type { EditedConfig } from '../config/config-choices.types.ts';
import { canonical } from './canonical.pure.ts';
import type { Digester } from './digest.types.ts';
import type { Entry } from './reconcile.types.ts';

const isConfig = ({ part: { locator } }: Entry): boolean => locator.kind === 'file' && locator.path === CONFIG_FILE;

function afterOwnEdit(entry: Entry, text: string, digest: Digester): Entry {
  const { part, current, recorded } = entry;
  if (current === undefined || recorded === undefined || recorded.policy === 'kept') return entry;
  if (recorded.digest !== digest(current)) return entry;
  return { ...entry, recorded: { ...recorded, digest: digest(canonical(part.locator, text)) } };
}

export const withOwnEdits = (
  entries: readonly Entry[],
  edited: EditedConfig | undefined,
  digest: Digester,
): readonly Entry[] =>
  edited === undefined
    ? entries
    : entries.map((entry) => (isConfig(entry) ? afterOwnEdit(entry, edited.text, digest) : entry));
