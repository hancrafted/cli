export function childPath(parent: string, name: string): string {
  return parent === '' ? name : `${parent}/${name}`;
}

function byCodeUnit(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export function inTreeOrder(paths: readonly string[]): readonly string[] {
  return [...paths].sort(byCodeUnit);
}
