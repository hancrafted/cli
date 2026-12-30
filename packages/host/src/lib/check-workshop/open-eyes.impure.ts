import { join } from 'node:path';
import { sandboxed } from '../isolation/sandbox-profile.pure.ts';
import { checkProfile, profilePaths } from './check-profile.pure.ts';
import type {
  CheckWorkshopPorts,
  MarkerGiven,
  OpenEyes,
  RefusalLog,
  RefusalSight,
  RowStart,
  Workbench,
} from './check-workshop.types.ts';
import { openRefusalLog } from './refusal-log.impure.ts';
import { openRefusalRow, rowArguments } from './refusal-row.impure.ts';
import { ROW_SLACK_MILLISECONDS, rowProfile } from './refusal-row.pure.ts';
import { visibleText } from './visible-text.pure.ts';

const TOUCH = '/usr/bin/touch';

const LOOK_MILLISECONDS = 5;

const FIRST_REFUSAL_WAIT_MILLISECONDS = 200;

const LONGEST_START_MILLISECONDS = 10_000;

const NO_LOG =
  'the log of macOS shows no refusal, so nobody can tell what a script tries. The program log needs an administrator account';

const NO_ROW = 'the steady row of our own refusals did not start, so nobody can tell what a script tries';

export async function waitFor(
  { clock }: Pick<CheckWorkshopPorts, 'clock'>,
  isDone: () => boolean,
  milliseconds: number,
): Promise<void> {
  const deadline = performance.now() + milliseconds;
  while (!isDone() && performance.now() < deadline) await clock.sleep(LOOK_MILLISECONDS);
}

async function refuseUnder(bench: Workbench, tag: string): Promise<void> {
  const { ports, prepared } = bench;
  const { base, root } = prepared;
  const profile = checkProfile(profilePaths(bench, root), tag);
  await ports.proc.run({
    ...sandboxed(profile, TOUCH, [join(base, tag)]),
    cwd: root,
    environment: ports.machine.baseEnvironment({}, () => true),
    output: 'capture',
  });
}

const blind = (reason: string, complaint: string): RefusalSight => ({
  kind: 'blind',
  reason: complaint === '' ? reason : `${reason}: ${visibleText(complaint)}`,
});

const rowStart = ({ ports, prepared, settings }: Workbench, tag: string): RowStart => ({
  ...sandboxed(rowProfile(tag), settings.rowProgram, rowArguments(prepared.base)),
  cwd: prepared.base,
  environment: ports.machine.baseEnvironment({ BUN_BE_BUN: '1' }, () => true),
  tag,
});

export const isOpen = ({ log, row }: OpenEyes): boolean => log.isReading() && row.isRunning();

export async function showsOwnRefusal(bench: Workbench, log: RefusalLog, given: MarkerGiven): Promise<boolean> {
  const watch = log.watch(given.tag);
  bench.markers.push(watch);
  await refuseUnder(bench, given.tag);
  await waitFor(bench.ports, () => watch.isNamed() || !log.isReading(), given.waitMilliseconds);
  return watch.isNamed() && log.isReading();
}

async function isAttached(bench: Workbench, log: RefusalLog, newTag: () => string): Promise<boolean> {
  const deadline = performance.now() + LONGEST_START_MILLISECONDS;
  while (log.isReading() && performance.now() < deadline) {
    const given = { tag: newTag(), waitMilliseconds: FIRST_REFUSAL_WAIT_MILLISECONDS };
    if (await showsOwnRefusal(bench, log, given)) return true;
  }
  return false;
}

async function isSteady({ ports }: Workbench, eyes: OpenEyes): Promise<boolean> {
  const watch = eyes.row.watch();
  const wasUnbroken = (): boolean => {
    const to = performance.now() - ROW_SLACK_MILLISECONDS;
    return watch.isUnbroken({ from: to - ROW_SLACK_MILLISECONDS, to });
  };
  await waitFor(ports, () => wasUnbroken() || !isOpen(eyes), LONGEST_START_MILLISECONDS);
  const steady = wasUnbroken() && isOpen(eyes);
  watch.stop();
  return steady;
}

export async function openEyes(bench: Workbench, prefix: string, newTag: () => string): Promise<RefusalSight> {
  const log = openRefusalLog(bench.settings.logProgram, prefix);
  if (!(await isAttached(bench, log, newTag))) {
    log.close();
    return blind(NO_LOG, log.complaint());
  }
  const row = openRefusalRow(log, rowStart(bench, newTag()));
  const eyes = { log, row };
  if (await isSteady(bench, eyes)) return { kind: 'clear', ...eyes };
  row.close();
  log.close();
  return blind(NO_ROW, row.complaint());
}
