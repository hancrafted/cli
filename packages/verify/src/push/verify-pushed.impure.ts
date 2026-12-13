import type { AbsolutePath, Io, Ports, SlotPool } from '@hancrafted/kernel';
import { readConfig } from '../facts/config.impure.ts';
import { changesSinceBase, gitCommonDir, headCommit, workingTreeStatus } from '../facts/git-facts.impure.ts';
import { planFor } from '../plan/plans.pure.ts';
import { runPlan } from '../schedule/run-plan.impure.ts';
import { pushTargetOf, type CheckoutState, type PushedCommit } from './push-target.pure.ts';
import { addWorktree, dependencyDriftOf, linkDependencies, removeWorktree } from './worktree.impure.ts';

type PushPorts = Pick<Ports, 'fs' | 'proc' | 'clock' | 'machine'> & { readonly slots: SlotPool };

export interface PushSession {
  readonly ports: PushPorts;
  readonly cwd: AbsolutePath;
  readonly io: Io;
}

export interface HookPush {
  stdin: string;
  inCheckout: () => Promise<boolean>;
}

const short = (commit: string | undefined): string => (commit ?? 'no commit').slice(0, 12);

async function inWorktree(session: PushSession, pushed: PushedCommit): Promise<boolean> {
  const { ports, cwd, io } = session;
  const label = `verify:push ${short(pushed.commit)}`;
  io.out(`▶ ${label}: not the clean checkout, so it runs in a temporary worktree of ${pushed.refs.join(', ')}\n`);
  const worktree = await addWorktree(ports, cwd, pushed.commit);
  try {
    linkDependencies(ports, cwd, worktree);
    const config = await readConfig(ports, worktree);
    const changes = { ...(await changesSinceBase(ports, worktree, config.baseBranch)), pushedRefs: pushed.refs };
    const { plan, notes } = planFor('push', config, changes);
    for (const note of notes) io.out(`${note}\n`);
    const owner = { repo: (await gitCommonDir(ports, cwd)) ?? cwd, worktree };
    const { testBudgetMilliseconds } = config;
    const context = { pool: ports.slots, ports, root: worktree, owner, testBudgetMilliseconds };
    return await runPlan({ ...plan, label }, context, io);
  } finally {
    await removeWorktree(ports, cwd, worktree);
  }
}

interface Fallback {
  pushed: PushedCommit;
  drift: readonly string[];
  checkout: CheckoutState;
}

function warnFallback(io: Io, { pushed, drift, checkout }: Fallback): void {
  const tree = `the working tree at ${short(checkout.head)}${checkout.clean ? '' : ' with its uncommitted changes'}`;
  io.err(
    `⚠ verify:push: ${short(pushed.commit)} (${pushed.refs.join(', ')}) changes ${drift.join(', ')}, so a temporary worktree cannot reuse this checkout's node_modules\n`,
  );
  io.err(
    `⚠ verify:push: verifying ${tree} instead; ${short(pushed.commit)} itself is NOT verified. Check it out, install and run hancrafted verify push\n`,
  );
}

export async function verifyPushed(session: PushSession, push: HookPush): Promise<boolean> {
  const { ports, cwd, io } = session;
  const checkout = { head: await headCommit(ports, cwd), clean: (await workingTreeStatus(ports, cwd)) === '' };
  const target = pushTargetOf(push.stdin, checkout);
  if (target.kind === 'working-tree') return push.inCheckout();
  if (target.kind === 'deletions-only') {
    io.out('✔ verify:push: nothing to verify, the push only deletes refs\n');
    return true;
  }
  const elsewhere = target.commits.filter((pushed) => pushed.where === 'worktree');
  const drifts = await Promise.all(elsewhere.map((pushed) => dependencyDriftOf(ports, cwd, pushed.commit)));
  const reusable = elsewhere.filter((_, index) => drifts[index]?.length === 0);
  elsewhere.forEach((pushed, index) => {
    const drift = drifts[index] ?? [];
    if (drift.length > 0) warnFallback(io, { pushed, drift, checkout });
  });
  const checkoutRuns = target.commits.length - reusable.length;
  if (checkoutRuns > 0 && !(await push.inCheckout())) return false;
  for (const pushed of reusable) if (!(await inWorktree(session, pushed))) return false;
  return true;
}
