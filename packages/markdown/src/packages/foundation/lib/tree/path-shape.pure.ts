const LEADING_DECORATION = /^(?:\.\/|\/)+/;

export function normalisePath(path: string): string {
  return path.replace(/\\/g, '/').replace(LEADING_DECORATION, '');
}
