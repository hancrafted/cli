export function splitLines(text: string): string[] {
  return text === '' ? [] : text.split('\n');
}

export function baseBranchFrom(originHead: string | undefined, configured: string | undefined): string {
  if (originHead !== undefined && originHead !== '') return originHead.replace(/^origin\//, '');
  return configured !== undefined && configured !== '' ? configured : 'main';
}

export function hookIndex(variables: Readonly<Record<string, string | undefined>>): Record<string, string> {
  const index = variables['GIT_INDEX_FILE'];
  return index === undefined || index === '' ? {} : { GIT_INDEX_FILE: index };
}

const HIDDEN_TAG = /^[a-zS] /;

export function hiddenFromStatus(lsFilesTags: string): string[] {
  return splitLines(lsFilesTags).filter((line) => HIDDEN_TAG.test(line));
}
