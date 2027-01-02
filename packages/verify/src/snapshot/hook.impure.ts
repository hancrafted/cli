import { join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';

import { describePlan } from '../command/describe-plan.pure.ts';
import { configAt } from '../facts/config.impure.ts';
import { changesSinceBase, folderInRepository } from '../facts/git-facts.impure.ts';
import type { Changes, GitHook, Plan, PlanName } from '../plan/plan.types.ts';
import { NO_CHANGES, planFor, PLANS, splitAtSnapshot, stepNames } from '../plan/plans.pure.ts';
import type { Planned } from '../plan/plans.types.ts';
import { gateAt, printLines } from '../schedule/gate-at.impure.ts';
import type { Session } from '../schedule/schedule.types.ts';
import { coveringStamp, stampCommit } from '../stamp/stamp.impure.ts';
import { dependencyDriftOf, indexTree, pathsBetween, peelCommit, snapshotBase } from './snapshot-git.impure.ts';
import { groupByCommit, pushLines, sendsObject, shortObject } from './snapshot.pure.ts';
import type { PushedCommit, SnapshotTree } from './snapshot.types.ts';
import { addWorktree, linkDependencies, removeWorktree } from './worktree.impure.ts';

interface ChangesToRead {
  changes: Changes['kind'];
  baseBranch: string;
}

interface Snapshot extends SnapshotTree, Planned {
  drift: (files: string) => string[];
}

async function runSnapshot(snapshot: Snapshot, session: Session): Promise<boolean> {
  const { ports, cwd, io } = session;
  const drift = await dependencyDriftOf(ports, cwd, snapshot.tree);
  if (drift.length > 0) {
    for (const line of snapshot.drift(drift.join(', '))) io.err(`✖ ${snapshot.plan.label}: ${line}\n`);
    return false;
  }
  const warn = (line: string) => io.err(`⚠ ${snapshot.plan.label}: ${line}\n`);
  const scope = { ports, cwd, warn };
  const worktree = await addWorktree(scope, snapshot);
  try {
    const folder = join(worktree, await folderInRepository(ports, cwd)) as AbsolutePath;
    linkDependencies(ports, cwd, folder);
    return await gateAt(session, folder, snapshot);
  } finally {
    await removeWorktree(scope, worktree);
  }
}

const withoutPlan = (hook: GitHook) => `nothing to verify, verify.gitHooks gives ${hook} no plan`;

async function pushedChanges(
  { ports, cwd }: Session,
  { changes: kind, baseBranch }: ChangesToRead,
  { commit, refs }: PushedCommit,
): Promise<Changes> {
  if (kind === 'none') return NO_CHANGES;
  const since = await changesSinceBase(ports, cwd, { baseBranch, commit });
  return kind === 'staged' ? { kind, paths: since.paths } : { ...since, pushedRefs: refs };
}

async function stagedChanges(
  { ports, cwd }: Session,
  { changes: kind, baseBranch }: ChangesToRead,
  { base, tree }: SnapshotTree,
): Promise<Changes> {
  if (kind === 'none') return NO_CHANGES;
  if (kind === 'staged') return { kind, paths: await pathsBetween(ports, cwd, { base, tree }) };
  const since = await changesSinceBase(ports, cwd, { baseBranch, commit: base });
  if (since.mergeBase === null) return since;
  return { ...since, paths: await pathsBetween(ports, cwd, { base: since.mergeBase, tree }) };
}

async function planPushed(pushed: PushedCommit, session: Session): Promise<Planned | undefined> {
  const config = await configAt(session, pushed.commit);
  const name = config.gitHooks['pre-push'];
  if (name === false) return undefined;
  const toRead = { changes: PLANS[name].changes, baseBranch: config.baseBranch };
  const { plan, notes } = planFor(name, config, await pushedChanges(session, toRead, pushed));
  const label = `${plan.label} ${shortObject(pushed.commit)}`;
  return { plan: { ...plan, label, priority: 'push' }, notes, config };
}

const pushDrift = (commit: string, name: PlanName) => (files: string) => [
  `${shortObject(commit)} has another ${files} than this checkout, so this checkout's node_modules cannot verify it`,
  `check out ${shortObject(commit)}, run npm ci, then hancrafted verify ${name}; its pass stamp lets this push through`,
];

async function verifyPushed(pushed: PushedCommit, dryRun: boolean, session: Session): Promise<boolean> {
  const { ports, cwd, io, mayStamp } = session;
  const planned = await planPushed(pushed, session);
  if (planned === undefined) {
    io.out(`✔ verify:push ${shortObject(pushed.commit)}: ${withoutPlan('pre-push')}\n`);
    return true;
  }
  if (dryRun) {
    printLines(io, describePlan(planned.plan, planned.notes));
    return true;
  }
  const steps = stepNames(planned.plan);
  if (mayStamp && (await coveringStamp(ports, cwd, { commit: pushed.commit, steps })) !== undefined) {
    io.out(
      `✔ verify:${planned.plan.name}: skipped, ${shortObject(pushed.commit)} already passed with this config and lockfile\n`,
    );
    return true;
  }
  io.out(`▶ ${planned.plan.label}: runs in a temporary worktree of ${pushed.refs.join(', ')}\n`);
  const snapshot = {
    ...planned,
    base: pushed.commit,
    tree: pushed.commit,
    drift: pushDrift(pushed.commit, planned.plan.name),
  };
  if (!(await runSnapshot(snapshot, session))) return false;
  if (!mayStamp) return true;
  io.out(`${await stampCommit(ports, cwd, { commit: pushed.commit, steps })}\n`);
  return true;
}

async function pushedCommits({ ports, cwd, io }: Session): Promise<PushedCommit[]> {
  const lines = pushLines(await io.readStdin());
  if (lines.length === 0) io.out('✔ verify:push: nothing to verify, git sends no ref\n');
  const sent = lines.filter(sendsObject);
  if (lines.length > 0 && sent.length === 0) io.out('✔ verify:push: nothing to verify, the push only deletes refs\n');
  const peeled: { commit: string; ref: string }[] = [];
  for (const line of sent) {
    const commit = await peelCommit(ports, cwd, line.local);
    if (commit === undefined) io.out(`○ verify:push: ${line.remoteRef} names no commit, nothing to verify there\n`);
    else peeled.push({ commit, ref: line.remoteRef });
  }
  return groupByCommit(peeled);
}

async function verifyPushHook(dryRun: boolean, session: Session): Promise<boolean> {
  for (const pushed of await pushedCommits(session)) if (!(await verifyPushed(pushed, dryRun, session))) return false;
  return true;
}

async function stagedSnapshot(session: Session): Promise<Snapshot | undefined> {
  const { ports, cwd } = session;
  const tree = await indexTree(ports, cwd);
  const base = await snapshotBase(ports, cwd);
  const config = await configAt(session, tree);
  const name = config.gitHooks['pre-commit'];
  if (name === false) return undefined;
  const toRead = { changes: PLANS[name].changes, baseBranch: config.baseBranch };
  const planned = planFor(name, config, await stagedChanges(session, toRead, { base, tree }));
  const plan: Plan = { ...planned.plan, priority: 'commit' };
  const drift = (files: string) => [
    `the staged ${files} differs from the one in this checkout, so this checkout's node_modules cannot verify the commit`,
    'stage the lockfile node_modules were installed from, or run npm ci on the staged one, then commit again',
  ];
  return { plan, notes: planned.notes, config, base, tree, drift };
}

async function preparedSnapshot(first: Snapshot, session: Session): Promise<Snapshot | undefined | 'failed'> {
  const { beforeSnapshot } = splitAtSnapshot(first.plan);
  if (beforeSnapshot.phases.length === 0) return first;
  const label = `${beforeSnapshot.label} before the snapshot`;
  const prepare = { plan: { ...beforeSnapshot, label, preflight: false }, notes: [], config: first.config };
  return (await gateAt(session, session.cwd, prepare)) ? stagedSnapshot(session) : 'failed';
}

function commitWithoutPlan({ io }: Session): boolean {
  io.out(`✔ verify:commit: ${withoutPlan('pre-commit')}\n`);
  return true;
}

async function verifyCommitHook(dryRun: boolean, session: Session): Promise<boolean> {
  const { io } = session;
  const first = await stagedSnapshot(session);
  if (first === undefined) return commitWithoutPlan(session);
  if (dryRun) {
    printLines(io, describePlan(first.plan, first.notes));
    return true;
  }
  const snapshot = await preparedSnapshot(first, session);
  if (snapshot === 'failed') return false;
  if (snapshot === undefined) return commitWithoutPlan(session);
  io.out(`▶ ${snapshot.plan.label}: runs in a temporary worktree of the staged tree ${shortObject(snapshot.tree)}\n`);
  return runSnapshot({ ...snapshot, plan: splitAtSnapshot(snapshot.plan).onSnapshot }, session);
}

export function verifyFromHook(hook: GitHook, dryRun: boolean, session: Session): Promise<boolean> {
  return hook === 'pre-push' ? verifyPushHook(dryRun, session) : verifyCommitHook(dryRun, session);
}
