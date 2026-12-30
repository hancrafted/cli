import { describe, expect, it } from 'vitest';
import type { AbsolutePath, IsolatedRepositoryPlace, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { memoryPorts } from '../memory-ports.impure.ts';
import type { MemoryFiles } from '../memory-ports.types.ts';
import { hostAgentHarness } from './host-agent-harness.impure.ts';

const REPOSITORY = '/repository' as AbsolutePath;

const PREPARED = '/tmp/prepared/copy' as AbsolutePath;

const CLONE = '/usr/bin/osascript';

const PLACE: IsolatedRepositoryPlace = { kind: 'isolated', repository: REPOSITORY, commit: 'HEAD' };

const PROXY_PORT = /"localhost:\d+"/g;

const COPY_NUMBER = /iso-\d+/g;

const ENDED: ProcessResult = { code: 0, stdout: 'made-up\n', stderr: '', milliseconds: 0 };

async function runAt(place: IsolatedRepositoryPlace, cloneCode = 0) {
  const respond = ({ command, args }: ProcessRequest, files: MemoryFiles): ProcessResult => {
    if (command !== CLONE) return ENDED;
    files.write(`${args.at(-1)}/a.txt`, 'cloned');
    return { ...ENDED, code: cloneCode };
  };
  const ports = memoryPorts({ variables: { HOME: '/home/someone', PATH: '/usr/bin' }, respond });
  const answer = hostAgentHarness(ports).run({ agent: 'copilot', message: 'count words', place });
  const outcome = await answer.then(
    () => 'ran',
    (error: Error) => error.message,
  );
  const commandLines = ports.ran().map(({ command, args }) => [command, ...args]);
  const profile = ports.ran().find(({ command }) => command === '/usr/bin/sandbox-exec')?.args[1];
  return { outcome, commandLines, profile: profile?.replace(PROXY_PORT, 'port').replace(COPY_NUMBER, 'iso') };
}

describe('success cases', () => {
  it('clones the prepared folder for the agent and copies no commit', async () => {
    // ARRANGE
    const fromAndTo = [PREPARED, expect.stringMatching(/^\/tmp\/iso-\d+\/copy$/)];
    // ACT
    const { outcome, commandLines } = await runAt({ ...PLACE, preparedCopy: PREPARED });
    // ASSERT
    expect(outcome).toBe('ran');
    expect(commandLines.filter(([command]) => command === CLONE).map((line) => line.slice(-2))).toEqual([fromAndTo]);
    expect(commandLines.filter((line) => line.includes('archive'))).toEqual([]);
  });
});

describe('failure cases', () => {
  it('starts no agent when the prepared folder cannot be cloned', async () => {
    // ARRANGE
    const expected = `cannot isolate: cloning ${PREPARED} failed: `;
    // ACT
    const { outcome, profile } = await runAt({ ...PLACE, preparedCopy: PREPARED }, 1);
    // ASSERT
    expect([outcome, profile]).toEqual([expected, undefined]);
  });
});

describe('edge cases', () => {
  it('gives the agent the same sandbox rules as without a prepared folder', async () => {
    // ARRANGE
    const plain = await runAt(PLACE);
    // ACT
    const prepared = await runAt({ ...PLACE, preparedCopy: PREPARED });
    // ASSERT
    expect(plain.profile).toContain('(deny default)');
    expect(prepared.profile).toBe(plain.profile);
  });
});
