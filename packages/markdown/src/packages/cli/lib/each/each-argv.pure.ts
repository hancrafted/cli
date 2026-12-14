import type { EachArgv } from './each.types.ts';

const EACH_FLAG = '--each';

function refused(reason: string): EachArgv {
  return { kind: 'refused', reason };
}

export function eachArgv(argv: readonly string[]): EachArgv {
  const at = argv.indexOf(EACH_FLAG);
  if (at === -1) return { kind: 'whole' };

  const folder = argv[at + 1];
  if (folder === undefined || folder.startsWith('--')) return refused(`${EACH_FLAG} needs a folder`);

  const rest = [...argv.slice(0, at), ...argv.slice(at + 2)];
  if (rest.includes(EACH_FLAG)) return refused(`${EACH_FLAG} is given once`);

  return { kind: 'each', folder, rest };
}
