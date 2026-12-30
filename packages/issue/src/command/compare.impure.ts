import type { AbsolutePath, ExitCode, Fs, Io } from '@hancrafted/kernel';
import { compareText } from '../compare/compare-text.pure.ts';
import { compareResults, isIncomplete } from '../compare/compare.pure.ts';
import { loadResult } from '../score/files.impure.ts';
import type { CompareArgs } from './args.types.ts';
import { printable } from './printable.pure.ts';
import { under } from './propose.impure.ts';
import { reasonOf } from './reason-of.pure.ts';

interface CompareRequest {
  readonly fs: Fs;
  readonly io: Io;
  readonly cwd: AbsolutePath;
  readonly args: CompareArgs;
}

const clean = (_key: string, value: unknown): unknown => (typeof value === 'string' ? printable(value) : value);

function comparedOf({ fs, cwd, args }: CompareRequest) {
  const load = (file: string) => loadResult(fs, under(cwd, file));
  const made = compareResults(load(args.first), load(args.second));
  if (made.kind === 'refused') throw new Error(made.problem);
  return made.comparison;
}

export function compare(request: CompareRequest): ExitCode {
  const { io, args } = request;
  try {
    const comparison = comparedOf(request);
    io.out(args.json ? `${JSON.stringify(comparison, clean)}\n` : compareText(comparison));
    return isIncomplete(comparison) ? 1 : 0;
  } catch (error) {
    io.err(`issue compare: ${printable(reasonOf(error))}\n`);
    return 2;
  }
}
