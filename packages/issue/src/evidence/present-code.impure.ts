import { reasonOf } from '../command/reason-of.pure.ts';
import type { Tracker } from '../ticket/tracker.types.ts';
import { shortCommit } from './short-commit.pure.ts';

export async function otherCode(tracker: Tracker, commit: string): Promise<string | undefined> {
  try {
    const tip = await tracker.tip();
    if (tip === commit) return undefined;
    return `the check ran on commit ${shortCommit(commit)}, and the default branch on GitHub is at ${shortCommit(tip)}`;
  } catch (error) {
    return `the present commit of the default branch cannot be read: ${reasonOf(error)}`;
  }
}
