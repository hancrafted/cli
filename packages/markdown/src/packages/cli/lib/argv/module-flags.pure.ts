const MODULE_FLAGS: Readonly<Record<string, string>> = {
  '--frontmatter': 'frontmatter',
  '--body': 'body-structure',
};

/** `--body` / `--frontmatter` pick one markdown Module; both or neither means every Module. */
export function moduleScopedArgv(argv: readonly string[]): readonly string[] {
  const rest = argv.filter((arg) => !(arg in MODULE_FLAGS));
  const keys = argv.filter((arg) => arg in MODULE_FLAGS).map((flag) => MODULE_FLAGS[flag]);
  const unique = [...new Set(keys)];
  return unique.length === 1 ? [unique[0], ...rest] : rest;
}
