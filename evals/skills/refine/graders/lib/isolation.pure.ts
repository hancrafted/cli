export const outsideAllowed = (changed: Readonly<Record<string, string>>, allowed: readonly string[]): string[] =>
  Object.keys(changed)
    .filter((path) => !allowed.some((prefix) => path.startsWith(prefix)))
    .sort();
