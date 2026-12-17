export const TYPESCRIPT_EXTENSIONS = ['.ts', '.mts', '.cts', '.tsx'];

export const TYPESCRIPT_LS_FILES = [
  'ls-files',
  '-z',
  '--cached',
  '--others',
  '--exclude-standard',
  '--',
  ...TYPESCRIPT_EXTENSIONS.map((extension) => `:(glob)**/*${extension}`),
];

export const TSC_LIST_FILES = ['--listFilesOnly'];

const TSC_NO_INPUTS_CODE = 'TS18003';

export function listsTypeScript(lsFilesOutput: string): boolean {
  return lsFilesOutput.split('\0').some((path) => TYPESCRIPT_EXTENSIONS.some((extension) => path.endsWith(extension)));
}

export function tscFoundInputs(tscOutput: string): boolean {
  return !tscOutput.includes(TSC_NO_INPUTS_CODE);
}
