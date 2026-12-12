const SEPARATORS: readonly string[] = ['/', '\\'];

export function isInsideRoot(root: string, target: string): boolean {
  if (target === root) return true;
  if (!target.startsWith(root)) return false;

  const lastOfRoot = root.charAt(root.length - 1);
  if (SEPARATORS.includes(lastOfRoot)) return true;

  return SEPARATORS.includes(target.charAt(root.length));
}
