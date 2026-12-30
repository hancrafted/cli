import { join } from 'node:path';
import type { AbsolutePath } from '@hancrafted/kernel';
import { inheritsInIsolation, scriptVariables } from '../isolation/isolation-environment.pure.ts';
import { openClone } from '../isolation/isolated-copy.impure.ts';
import type { IsolatedCopy } from '../isolation/isolation.types.ts';
import { sandboxed } from '../isolation/sandbox-profile.pure.ts';
import { checkProfile, openSearchPath, profilePaths } from './check-profile.pure.ts';
import type { Attempt, GivenRun, ScriptStart, TaggedScript, Workbench } from './check-workshop.types.ts';
import { endLeftovers } from './leftover-processes.impure.ts';
import { startScript } from './script-process.impure.ts';

const BASH = '/bin/bash';

const LONGEST_MARKER_WAIT_MILLISECONDS = 3000;

const LEFT_RUNNING = 'a process of the script could not be ended, so nobody can tell what it still tries';

const NO_MARKER = 'the log of macOS did not show a refusal of our own right after the run';

function placeScript({ ports }: Workbench, { temporary }: IsolatedCopy, script: string) {
  const home = join(temporary, 'home') as AbsolutePath;
  const file = join(temporary, 'check.sh') as AbsolutePath;
  ports.fs.makeDirectory(home, true);
  ports.fs.write(file, script);
  return { home, file };
}

function scriptStart(bench: Workbench, copy: IsolatedCopy, { script, tag }: TaggedScript): ScriptStart {
  const { ports, origin, settings } = bench;
  const { home, file } = placeScript(bench, copy, script);
  const profile = checkProfile(profilePaths(bench, copy.root), tag);
  const searchPath = openSearchPath(origin.searchPath, origin.home);
  const additions = { ...scriptVariables(copy.temporary, searchPath), HOME: home, npm_config_update_notifier: 'false' };
  return {
    ...sandboxed(profile, BASH, [file]),
    cwd: copy.root,
    environment: ports.machine.baseEnvironment(additions, (name) => !inheritsInIsolation(name)),
    limitMilliseconds: settings.runLimitMilliseconds,
  };
}

function unseenAfter(noneLeft: boolean, markerShown: boolean): string | undefined {
  if (!noneLeft) return LEFT_RUNNING;
  return markerShown ? undefined : NO_MARKER;
}

async function runIn(bench: Workbench, copy: IsolatedCopy, given: GivenRun): Promise<Attempt> {
  const { ports } = bench;
  const { witness, log, earliestStart } = given;
  const tag = witness.newTag();
  const start = scriptStart(bench, copy, { script: given.script, tag });
  await ports.clock.sleep(Math.max(0, earliestStart - ports.clock.now()));
  const watch = log.watch(tag);
  const process = startScript(start);
  const end = await process.ended;
  const endedAt = ports.clock.now();
  const noneLeft = await endLeftovers(ports, copy);
  const output = await process.output();
  const markerShown = await witness.showsOwnRefusal(log, LONGEST_MARKER_WAIT_MILLISECONDS);
  const run = { ...end, output, refusals: watch.refusals() };
  watch.stop();
  return { run, endedAt, unseen: unseenAfter(noneLeft, markerShown) };
}

export async function attemptRun(bench: Workbench, given: GivenRun): Promise<Attempt> {
  const copy = await openClone(bench.ports, bench.prepared.root);
  try {
    return await runIn(bench, copy, given);
  } finally {
    await copy.remove();
  }
}
