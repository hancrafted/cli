const NOT_CI: ReadonlySet<string> = new Set(['', '0', 'false']);

export function continuousIntegrationOf(variables: Readonly<Record<string, string | undefined>>): boolean {
  return !NOT_CI.has((variables['CI'] ?? '').trim().toLowerCase());
}
