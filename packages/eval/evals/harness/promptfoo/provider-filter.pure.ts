import type { ConfiguredProvider } from './run-config.pure.ts';

const FLAGS = ['--filter-providers', '--filter-targets'];

function patternOf(passthrough: readonly string[]): string | undefined {
  const found = passthrough.flatMap((argument, index) =>
    FLAGS.flatMap((flag) => {
      if (argument === flag) return passthrough[index + 1] === undefined ? [] : [passthrough[index + 1]];
      return argument.startsWith(`${flag}=`) ? [argument.slice(flag.length + 1)] : [];
    }),
  );
  return found.at(-1);
}

function regexOf(pattern: string): RegExp | undefined {
  try {
    return new RegExp(pattern);
  } catch {
    return undefined;
  }
}

export function providersToRun(
  providers: readonly ConfiguredProvider[],
  passthrough: readonly string[],
): readonly ConfiguredProvider[] {
  const pattern = patternOf(passthrough);
  const regex = pattern === undefined || pattern === '' ? undefined : regexOf(pattern);
  if (regex === undefined) return providers;
  return providers.filter(({ id, label }) => regex.test(id) || (label !== undefined && regex.test(label)));
}
