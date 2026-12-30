import { join } from 'node:path';
import type { AbsolutePath, CheckRun } from '@hancrafted/kernel';
import { stopHereWhenEnding, trackLastTask } from '../end-on-signal.impure.ts';
import { inheritsInIsolation, scriptVariables } from '../isolation/isolation-environment.pure.ts';
import { openClone } from '../isolation/isolated-copy.impure.ts';
import type { IsolatedCopy } from '../isolation/isolation.types.ts';
import { sandboxed } from '../isolation/sandbox-profile.pure.ts';
import { askedByUs, checkProfile, openSearchPath, profilePaths } from './check-profile.pure.ts';
import { NO_TIME_LEFT } from './check-verdict.pure.ts';
import type { Attempt, GivenRun, RefusalWatch, ScriptStart, Workbench } from './check-workshop.types.ts';
import { endLeftovers, endLeftoversNow } from './leftover-processes.impure.ts';
import { ROW_LEAD_MILLISECONDS, ROW_SLACK_MILLISECONDS } from './refusal-row.pure.ts';
import { startScript } from './script-process.impure.ts';

const BASH = '/bin/bash';

const LONGEST_MARKER_WAIT_MILLISECONDS = 3000;

const LEFT_RUNNING = 'a process of the script could not be ended, so nobody can tell what it still tries';

const NO_MARKER = 'the log of macOS did not show a refusal of our own right after the run';

const GAP_IN_ROW = 'the log of macOS did not show every refusal of our own around the run';

function placeScript({ ports }: Workbench, { temporary }: IsolatedCopy, script: string) {
  const home = join(temporary, 'home') as AbsolutePath;
  const file = join(temporary, 'check.sh') as AbsolutePath;
  ports.fs.makeDirectory(home, true);
  ports.fs.write(file, script);
  return { home, file };
}

function scriptStart(
  bench: Workbench,
  copy: IsolatedCopy,
  { script, tag }: Pick<GivenRun, 'script'> & { readonly tag: string },
): Omit<ScriptStart, 'limitMilliseconds'> {
  const { ports, origin } = bench;
  const { home, file } = placeScript(bench, copy, script);
  const profile = checkProfile(profilePaths(bench, copy.root), tag);
  const searchPath = openSearchPath(origin.searchPath, origin.home);
  const additions = {
    ...scriptVariables(copy.temporary, searchPath),
    HOME: home,
    npm_config_update_notifier: 'false',
    PYTHONDONTWRITEBYTECODE: '1',
  };
  return {
    ...sandboxed(profile, BASH, [file]),
    cwd: copy.root,
    environment: ports.machine.baseEnvironment(additions, (name) => !inheritsInIsolation(name)),
  };
}

function unseenAfter(noneLeft: boolean, markerShown: boolean, rowShown: boolean): string | undefined {
  if (!noneLeft) return LEFT_RUNNING;
  if (!markerShown) return NO_MARKER;
  return rowShown ? undefined : GAP_IN_ROW;
}

async function runToTheEnd({ ports }: Workbench, copy: IsolatedCopy, start: ScriptStart) {
  const forgetSearch = trackLastTask(() => endLeftoversNow(copy));
  const process = startScript(start);
  const end = await process.ended;
  const endedAt = performance.now();
  const noneLeft = await endLeftovers(ports, copy);
  forgetSearch();
  return { end: { ...end, output: await process.output() }, endedAt, noneLeft };
}

const seenBy = (watch: RefusalWatch, asked: readonly string[]): Pick<CheckRun, 'refusals' | 'isUnclear'> => ({
  refusals: watch.refusals(asked),
  ...(watch.isUnclear(asked) ? { isUnclear: true } : {}),
});

async function runIn(bench: Workbench, copy: IsolatedCopy, given: GivenRun): Promise<Attempt> {
  const { ports, settings } = bench;
  const { witness, eyes, earliestStart, deadline } = given;
  const tag = witness.newTag();
  const start = scriptStart(bench, copy, { script: given.script, tag });
  const watch = eyes.log.watch(tag);
  const rowWatch = eyes.row.watch();
  try {
    await ports.clock.sleep(Math.max(ROW_LEAD_MILLISECONDS, earliestStart - performance.now()));
    await stopHereWhenEnding();
    const startedAt = performance.now();
    const limitMilliseconds = Math.min(settings.runLimitMilliseconds, deadline - startedAt);
    if (limitMilliseconds <= 0) return { endedAt: startedAt, unseen: NO_TIME_LEFT };
    const { end, endedAt, noneLeft } = await runToTheEnd(bench, copy, { ...start, limitMilliseconds });
    const span = { from: startedAt - ROW_SLACK_MILLISECONDS, to: performance.now() + ROW_SLACK_MILLISECONDS };
    const markerShown = await witness.showsOwnRefusal(eyes.log, LONGEST_MARKER_WAIT_MILLISECONDS);
    const rowShown = await witness.showsWholeRow(eyes, rowWatch, span);
    const run = { ...end, ...seenBy(watch, askedByUs(bench)) };
    return { run, endedAt, unseen: unseenAfter(noneLeft, markerShown, rowShown) };
  } finally {
    watch.stop();
    rowWatch.stop();
  }
}

export async function attemptRun(bench: Workbench, given: GivenRun): Promise<Attempt> {
  const copy = await openClone(bench.ports, bench.prepared.root);
  try {
    return await runIn(bench, copy, given);
  } finally {
    await copy.remove();
  }
}
