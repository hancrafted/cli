import type { NamedPlaces } from '@hancrafted/kernel';

const optionOf = (flag: string, value: string | undefined): string[] => (value === undefined ? [] : [flag, value]);

export function wholeArgv(argv: readonly string[], { root, config }: NamedPlaces, file: string | undefined): string[] {
  const callFile = argv.includes('--each') ? undefined : file;
  return [...argv, ...optionOf('--root', root), ...optionOf('--config', config ?? callFile)];
}
