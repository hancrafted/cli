import { join } from 'node:path';
import { sandboxed } from '../isolation/sandbox-profile.pure.ts';
import { checkProfile, profilePaths } from './check-profile.pure.ts';
import type {
  CheckWorkshopPorts,
  RefusalLog,
  RefusalSight,
  RefusalWitness,
  Workbench,
} from './check-workshop.types.ts';
import { openRefusalLog } from './refusal-log.impure.ts';
import { visibleText } from './visible-text.pure.ts';

const TOUCH = '/usr/bin/touch';

const LOOK_MILLISECONDS = 5;

const FIRST_REFUSAL_WAIT_MILLISECONDS = 200;

const LONGEST_START_MILLISECONDS = 10_000;

async function waitFor(
  { clock }: Pick<CheckWorkshopPorts, 'clock'>,
  isDone: () => boolean,
  milliseconds: number,
): Promise<void> {
  const deadline = clock.now() + milliseconds;
  while (!isDone() && clock.now() < deadline) await clock.sleep(LOOK_MILLISECONDS);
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

const blind = (complaint: string): RefusalSight => ({
  kind: 'blind',
  reason: `the log of macOS shows no refusal, so nobody can tell what a script tries. The program log needs an administrator account${complaint === '' ? '' : `: ${visibleText(complaint)}`}`,
});

export function refusalWitness(bench: Workbench): RefusalWitness {
  const { clock, machine } = bench.ports;
  const prefix = machine.randomId();
  const newTag = (): string => `${prefix}-${machine.randomId()}`;
  let current: RefusalLog | undefined;

  async function showsOwnRefusal(log: RefusalLog, waitMilliseconds: number): Promise<boolean> {
    const tag = newTag();
    const watch = log.watch(tag);
    await refuseUnder(bench, tag);
    await waitFor(bench.ports, () => watch.isNamed() || !log.isReading(), waitMilliseconds);
    watch.stop();
    return watch.isNamed() && log.isReading();
  }

  async function look(): Promise<RefusalSight> {
    if (current?.isReading() === true) return { kind: 'clear', log: current };
    const log = openRefusalLog(bench.settings.logProgram, prefix);
    current = log;
    const deadline = clock.now() + LONGEST_START_MILLISECONDS;
    while (log.isReading() && clock.now() < deadline) {
      if (await showsOwnRefusal(log, FIRST_REFUSAL_WAIT_MILLISECONDS)) return { kind: 'clear', log };
    }
    log.close();
    return blind(log.complaint());
  }

  return { look, newTag, showsOwnRefusal, close: () => current?.close() };
}
