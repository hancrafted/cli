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
