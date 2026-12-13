export function splitLines(text: string): string[] {
  return text === '' ? [] : text.split('\n');
}

export function pushedRefsOf(stdin: string): string[] {
  return splitLines(stdin)
    .map((line) => line.trim().split(/\s+/)[2])
    .filter((ref): ref is string => ref !== undefined && ref !== '');
}

export function baseBranchFrom(originHead: string | undefined, configured: string | undefined): string {
  if (originHead !== undefined && originHead !== '') return originHead.replace(/^origin\//, '');
  return configured !== undefined && configured !== '' ? configured : 'main';
}
