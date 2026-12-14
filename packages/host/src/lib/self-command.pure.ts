const EMBEDDED_ENTRY_PREFIXES: readonly string[] = ['/$bunfs/', 'B:/~BUN/', 'B:\\~BUN\\'];

export function selfCommand(execPath: string, entry: string | undefined): readonly string[] {
  const embedded = entry === undefined || EMBEDDED_ENTRY_PREFIXES.some((prefix) => entry.startsWith(prefix));
  return embedded ? [execPath] : [execPath, entry];
}
