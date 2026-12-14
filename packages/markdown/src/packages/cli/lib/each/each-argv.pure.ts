import { DEFAULT_CONFIG } from '../argv/usage.pure.ts';
import type { EachArgv } from './each.types.ts';

export const EACH_FLAG = '--each';

const FIXED_PER_FOLDER: readonly string[] = ['--root', '--config', '--help'];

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

  const fixed = rest.find((token) => FIXED_PER_FOLDER.includes(token));
  if (fixed !== undefined) {
    return refused(
      `${fixed} cannot be combined with ${EACH_FLAG}: each folder is the root and holds its own ${DEFAULT_CONFIG}`,
    );
  }
  return { kind: 'each', folder, rest };
}
