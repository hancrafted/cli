import type { AbsolutePath, ExitCode } from '@hancrafted/kernel';
import { resultLock } from '../score/result-lock.impure.ts';
import { printable } from './printable.pure.ts';
import { under } from './propose.impure.ts';
import { reasonOf } from './reason-of.pure.ts';
import type { ScoreRequest } from './score-command.types.ts';
import type { LockedWork } from './under-lock.types.ts';

type Request = Pick<ScoreRequest, 'io' | 'ports'>;

function failed({ io }: Request, error: unknown, usage = ''): ExitCode {
  const lines = reasonOf(error)
    .split('\n')
    .map((line) => `issue score: ${printable(line)}\n`);
  io.err(`${lines.join('')}${usage}`);
  return 2;
}

type Made<Planned> =
  | { readonly kind: 'planned'; readonly plan: Planned }
  | { readonly kind: 'failed'; readonly code: ExitCode };

async function made<Planned>(request: Request, { plan, usage }: LockedWork<Planned>): Promise<Made<Planned>> {
  try {
    return { kind: 'planned', plan: await plan() };
  } catch (error) {
    return { kind: 'failed', code: failed(request, error, `${usage}\n`) };
  }
}

export function fileToLock(
  { cwd, ports }: Pick<ScoreRequest, 'cwd' | 'ports'>,
  result: string,
): AbsolutePath | undefined {
  const file = under(cwd, result);
  return ports.fs.kindOf(file, true) === undefined ? undefined : file;
}

export async function underLock<Planned extends { readonly file: AbsolutePath }>(
  request: Request,
  locked: LockedWork<Planned>,
): Promise<ExitCode> {
  const lock = resultLock(request.ports);
  try {
    if (locked.stored !== undefined) lock.take(locked.stored);
    const first = await made(request, locked);
    if (first.kind === 'failed') return first.code;
    if (locked.starts) lock.take(first.plan.file);
    return await locked.work(first.plan);
  } catch (error) {
    return failed(request, error);
  } finally {
    lock.release();
  }
}
