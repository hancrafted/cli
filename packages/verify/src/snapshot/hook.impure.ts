import { join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';

import { describePlan } from '../command/describe-plan.pure.ts';
import { configAt } from '../facts/config.impure.ts';
import { changesSinceBase, folderInRepository } from '../facts/git-facts.impure.ts';
import { planFor, splitAtSnapshot, stepNames } from '../plan/plans.pure.ts';
import type { HookKind, Planned } from '../plan/plans.types.ts';
import { gateAt, printLines } from '../schedule/gate-at.impure.ts';
import type { Session } from '../schedule/schedule.types.ts';
import { coveringStamp, stampCommit } from '../stamp/stamp.impure.ts';
import { dependencyDriftOf, indexTree, pathsBetween, peelCommit, snapshotBase } from './snapshot-git.impure.ts';
import { groupByCommit, pushLines, sendsObject, shortObject } from './snapshot.pure.ts';
import type { PushedCommit, SnapshotTree } from './snapshot.types.ts';
import { addWorktree, linkDependencies, removeWorktree } from './worktree.impure.ts';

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

async function planPushed(pushed: PushedCommit, { ports, cwd }: Session): Promise<Planned> {
  const config = await configAt(ports, cwd, pushed.commit);
  const since = await changesSinceBase(ports, cwd, { baseBranch: config.baseBranch, commit: pushed.commit });
  const { plan, notes } = planFor('push', config, { ...since, pushedRefs: pushed.refs });
  return { plan: { ...plan, label: `verify:push ${shortObject(pushed.commit)}` }, notes, config };
}

const pushDrift = (commit: string) => (files: string) => [
  `${shortObject(commit)} has another ${files} than this checkout, so this checkout's node_modules cannot verify it`,
  `check out ${shortObject(commit)}, run npm ci, then hancrafted verify push; its pass stamp lets this push through`,
];

async function verifyPushed(pushed: PushedCommit, dryRun: boolean, session: Session): Promise<boolean> {
  const { ports, cwd, io, mayStamp } = session;
  const planned = await planPushed(pushed, session);
  if (dryRun) {
    printLines(io, describePlan(planned.plan, planned.notes));
    return true;
  }
  const steps = stepNames(planned.plan);
  if (mayStamp && (await coveringStamp(ports, cwd, { commit: pushed.commit, steps })) !== undefined) {
    io.out(`✔ verify:push: skipped, ${shortObject(pushed.commit)} already passed with this config and lockfile\n`);
    return true;
  }
  io.out(`▶ ${planned.plan.label}: runs in a temporary worktree of ${pushed.refs.join(', ')}\n`);
  const snapshot = { ...planned, base: pushed.commit, tree: pushed.commit, drift: pushDrift(pushed.commit) };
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

async function stagedSnapshot({ ports, cwd }: Session): Promise<Snapshot> {
  const tree = await indexTree(ports, cwd);
  const base = await snapshotBase(ports, cwd);
  const config = await configAt(ports, cwd, tree);
  const { plan, notes } = planFor('commit', config, {
    kind: 'staged',
    paths: await pathsBetween(ports, cwd, { base, tree }),
  });
  const drift = (files: string) => [
    `the staged ${files} differs from the one in this checkout, so this checkout's node_modules cannot verify the commit`,
    'stage the lockfile node_modules were installed from, or run npm ci on the staged one, then commit again',
  ];
  return { plan, notes, config, base, tree, drift };
}

async function verifyCommitHook(dryRun: boolean, session: Session): Promise<boolean> {
  const first = await stagedSnapshot(session);
  if (dryRun) {
    printLines(session.io, describePlan(first.plan, first.notes));
    return true;
  }
  const { beforeSnapshot } = splitAtSnapshot(first.plan);
  const label = `${beforeSnapshot.label} before the snapshot`;
  const prepare = { plan: { ...beforeSnapshot, label, preflight: false }, notes: [], config: first.config };
  const prepared = prepare.plan.phases.length > 0;
  if (prepared && !(await gateAt(session, session.cwd, prepare))) return false;
  const snapshot = prepared ? await stagedSnapshot(session) : first;
  session.io.out(`▶ verify:commit: runs in a temporary worktree of the staged tree ${shortObject(snapshot.tree)}\n`);
  return runSnapshot({ ...snapshot, plan: splitAtSnapshot(snapshot.plan).onSnapshot }, session);
}

export function verifyFromHook(name: HookKind, dryRun: boolean, session: Session): Promise<boolean> {
  return name === 'push' ? verifyPushHook(dryRun, session) : verifyCommitHook(dryRun, session);
}
