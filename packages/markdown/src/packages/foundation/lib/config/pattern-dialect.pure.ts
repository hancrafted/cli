export function dialectPattern(pattern: string): RegExp {
  return new RegExp(pattern, 'u');
}

export function compiles(pattern: string): boolean {
  try {
    dialectPattern(pattern);
    return true;
  } catch {
    return false;
  }
}

export function patternWayOut(written: unknown): string {
  if (typeof written !== 'string') return 'must be text that holds a regular expression';
  if (written === '') return 'is empty; write a regular expression, or remove the key';
  return 'does not compile as a JavaScript regular expression with the flag u; look for an open bracket or a needless backslash, such as \\-';
}
