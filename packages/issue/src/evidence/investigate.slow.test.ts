import type { AbsolutePath } from '@hancrafted/kernel';
import { hostCheckWorkshop, nodePorts } from '@hancrafted/host';
import { memoryAgentHarness, memoryPorts } from '@hancrafted/host/testing';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { evidenceAnswer, evidenceDocument } from '../fixtures/evidence-fixtures.pure.ts';
import { configDocument, waitingTicket } from '../fixtures/triage-fixtures.pure.ts';
import { LIMIT_MILLISECONDS } from '../triage/time-limit.pure.ts';
import { investigate } from './investigate.impure.ts';

const onMac = nodePorts().machine.platform === 'darwin';

const TIME_LEFT_MILLISECONDS = 20_000;

const TIME_FOR_TWO_MILLISECONDS = 40_000;

const LONGEST_END_MILLISECONDS = 30_000;

const SLEEPS = { inTheGroup: 'sleep 49031', outsideTheGroup: 'sleep 49032' };

const WITHOUT_END = [
  `/usr/bin/perl -MPOSIX -e 'exit if fork; POSIX::setsid(); exec "${SLEEPS.outsideTheGroup}"'`,
  SLEEPS.inTheGroup,
  'exit 10',
].join('\n');

const TOO_LONG = 'check the evidence: the checks did not end within the 10 minutes of the ticket';

const SOLVED = 'echo it-ran; exit 10';

const ports = nodePorts();

let repository = '' as AbsolutePath;

const run = (command: string, ...args: readonly string[]) =>
  ports.proc.run({
    ...{ command, args, cwd: repository, output: 'capture' },
    environment: ports.machine.baseEnvironment({ GIT_CONFIG_GLOBAL: '/dev/null' }, (name) => name.startsWith('GIT_')),
  });

const isRunning = async (command: string): Promise<boolean> => (await run('/usr/bin/pgrep', '-f', command)).code === 0;

const sleeping = () => Promise.all(Object.values(SLEEPS).map(isRunning));

interface Scripts {
  readonly script: string;
  readonly gone?: { readonly quote: string; readonly script: string };
}

function investigated({ script, gone }: Scripts, timeLeft: number) {
  const deadline = ports.clock.now() + timeLeft;
  const config = { ...evidenceDocument(configDocument()), prepare: [] } as unknown as TriageConfig;
  const answer = JSON.stringify(evidenceAnswer({ check: { script, covers: 'the dead link' }, gone }));
  const { assets } = memoryPorts({
    assets: { 'packages/issue/assets/triage/SKILL.md': '', 'packages/issue/assets/triage-evidence/SKILL.md': '' },
  });
  const given = {
    ...{ assets, config, proc: ports.proc, machine: ports.machine, cwd: repository, agent: 'copilot' as const },
    agentHarness: memoryAgentHarness({ run: () => ({ output: answer }) }),
    checkWorkshop: hostCheckWorkshop(ports),
    spentMilliseconds: () => LIMIT_MILLISECONDS - (deadline - ports.clock.now()),
  };
  return { deadline, result: investigate(given, waitingTicket()) };
}

beforeAll(async () => {
  repository = ports.fs.makeTemporaryDirectory('investigate-');
  ports.fs.write(`${repository}/a.txt` as AbsolutePath, 'a');
  const author = ['-c', 'user.name=a', '-c', 'user.email=a@a.invalid'];
  await run('git', 'init', '--quiet');
  await run('git', 'add', '--all');
  await run('git', ...author, 'commit', '--quiet', '--message', 'first');
});

afterAll(() => ports.fs.remove(repository));

describe('success cases', () => {
  it.runIf(onMac)('trusts a check that ends in the time of its ticket', async () => {
    // ARRANGE
    const expected = { result: 'solved', exitCode: 10, output: 'it-ran\n', reasons: [] };
    // ACT
    const { judged } = await investigated({ script: SOLVED }, LIMIT_MILLISECONDS).result;
    // ASSERT
    expect(judged).toMatchObject({ kind: 'proposed', finding: { check: expected } });
  });
});

describe('failure cases', () => {
  it.runIf(onMac)('ends every process of a check with the time of its ticket', async () => {
    // ARRANGE
    const { deadline, result } = investigated({ script: WITHOUT_END }, TIME_LEFT_MILLISECONDS);
    // ACT
    const started = await vi.waitUntil(async () => (await sleeping()).every(Boolean), TIME_LEFT_MILLISECONDS);
    const { judged } = await result;
    // ASSERT
    expect(started).toBe(true);
    expect([judged, await sleeping()]).toEqual([{ kind: 'failed', problems: [TOO_LONG] }, [false, false]]);
    expect(ports.clock.now() - deadline).toBeLessThan(LONGEST_END_MILLISECONDS);
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('gives the second script only the time that the first one left', async () => {
    // ARRANGE
    const gone = { quote: 'markdown check', script: WITHOUT_END };
    const { deadline, result } = investigated({ script: SOLVED, gone }, TIME_FOR_TWO_MILLISECONDS);
    // ACT
    const { judged } = await result;
    // ASSERT
    expect([judged, await sleeping()]).toEqual([{ kind: 'failed', problems: [TOO_LONG] }, [false, false]]);
    expect(ports.clock.now() - deadline).toBeLessThan(LONGEST_END_MILLISECONDS);
  });
});
