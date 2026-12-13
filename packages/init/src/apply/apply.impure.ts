import {
  appendStep,
  ensurePackageJsonStep,
  managedBlockStep,
  mergeJsonStep,
  mergeStep,
  noticeStep,
  ofKind,
  retireStep,
  symlinkStep,
  writeStep,
} from './apply-files.impure.ts';
import { commandStep, ensureGitRepoStep, installStep } from './apply-commands.impure.ts';
import { ensureLabels } from './labels.impure.ts';
import type { Action } from '../plan/plan.types.ts';
import type { ApplyOptions, ApplyPorts, ApplyReport, Session } from './session.types.ts';

export async function apply(actions: Action[], ports: ApplyPorts, options: ApplyOptions): Promise<ApplyReport> {
  const session: Session = {
    ports,
    cwd: options.cwd,
    dryRun: options.dryRun ?? false,
    log: options.log ?? (() => undefined),
    tracker: options.tracker,
  };
  await ensureGitRepoStep(session);
  ensurePackageJsonStep(session);
  mergeStep(actions, session);
  mergeJsonStep(actions, session);
  managedBlockStep(actions, session);
  appendStep(actions, session);
  await installStep(actions, session);
  writeStep(actions, session);
  retireStep(actions, session);
  symlinkStep(actions, session);
  noticeStep(actions, session);
  await commandStep(actions, session);
  const labels = ofKind(actions, 'ensureLabels').flatMap((action) => action.labels);
  return { notices: await ensureLabels(labels, session) };
}
