import type { Io } from '@hancrafted/kernel';
import type { DecisionStore } from '../record/decision.types.ts';
import type { TriageArgs } from './args.types.ts';
import type { Triaged } from './issue-command.types.ts';
import { printable } from './printable.pure.ts';
import { triagedText } from './report.pure.ts';

export function printTriaged(io: Io, args: TriageArgs, triaged: Triaged): void {
  const { out, err } = triagedText(args, triaged);
  if (out !== '') io.out(out);
  if (err !== '') io.err(err);
}

export function warnUnreadable(io: Io, store: DecisionStore): void {
  for (const { file, problem } of store.read().unreadable)
    io.err(`issue triage: unreadable record ${printable(file)}: ${printable(problem)}\n`);
}
