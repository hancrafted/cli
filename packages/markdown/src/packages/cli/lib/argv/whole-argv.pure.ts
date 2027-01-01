import type { NamedPlaces } from '@hancrafted/kernel';

import type { HandedConfig } from '../../../foundation/lib/config/handed-config.types.ts';

const optionOf = (flag: string, value: string | undefined): string[] => (value === undefined ? [] : [flag, value]);

export function wholeArgv(
  argv: readonly string[],
  { root, config }: NamedPlaces,
  handed: HandedConfig | undefined,
): string[] {
  const handedFile = argv.includes('--each') ? undefined : handed?.file;
  return [...argv, ...optionOf('--root', root), ...optionOf('--config', config ?? handedFile)];
}
