const MODULE_FLAGS: ReadonlyMap<string, string> = new Map([
  ['--frontmatter', 'frontmatter'],
  ['--body', 'body-structure'],
]);

export function moduleScopedArgv(argv: readonly string[]): readonly string[] {
  const rest = argv.filter((arg) => !MODULE_FLAGS.has(arg));
  const keys = argv.flatMap((arg) => MODULE_FLAGS.get(arg) ?? []);
  const unique = [...new Set(keys)];
  return unique.length === 1 ? [unique[0], ...rest] : rest;
}
