export const TYPESCRIPT_LS_FILES = [
  'ls-files',
  '-z',
  '--cached',
  '--others',
  '--exclude-standard',
  '--',
  ...['.ts', '.mts', '.cts', '.tsx'].map((extension) => `:(glob)**/*${extension}`),
];

export const TSC_LIST_FILES = ['--listFilesOnly', '--pretty', 'false'];

const TSC_NO_INPUTS_CODE = 'TS18003';

const TSC_ERROR_CODE = /error (TS\d+)/g;

export function tscFoundInputs(tscOutput: string): boolean {
  const codes = new Set(Array.from(tscOutput.matchAll(TSC_ERROR_CODE), ([, code]) => code));
  return !(codes.size === 1 && codes.has(TSC_NO_INPUTS_CODE));
}
