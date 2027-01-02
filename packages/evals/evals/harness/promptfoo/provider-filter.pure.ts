import type { ConfiguredProvider } from './run-config.pure.ts';

function regexOf(pattern: string): RegExp | undefined {
  try {
    return new RegExp(pattern);
  } catch {
    return undefined;
  }
}

export function providersToRun(
  providers: readonly ConfiguredProvider[],
  pattern: string | undefined,
): readonly ConfiguredProvider[] {
  const regex = pattern === undefined ? undefined : regexOf(pattern);
  if (regex === undefined) return providers;
  return providers.filter(({ id, label }) => regex.test(id) || (label !== undefined && regex.test(label)));
}
