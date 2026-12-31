import { existsSync } from 'node:fs';
import { hostAgentHarness } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, AgentTask, ProcessRequest, ProcessResult } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import {
  answered,
  answeringServer,
  dialOnly,
  ISOLATED_AGENTS,
  KEYCHAIN,
  SANDBOX,
  TOKEN,
  tunnelStatus,
  watchTemporaryFolders,
} from './support/isolated-agents.ts';
import { ALLOWED, ATTEMPTS, sandboxWorld } from './support/sandbox-world.ts';
import { ORDINARY_SHELL, PLAIN_SHELL, PLANTED, UNLEASHED } from './support/shell.ts';

const PLACE = { kind: 'isolated', repository: '/repository' as AbsolutePath, commit: 'HEAD' } as const;
const MESSAGE = 'count the words';
const onMac = process.platform === 'darwin';
const [OPEN, CLOSED] = [200, 403];

interface Setup {
  readonly platform?: string;
  readonly keychain?: ProcessResult;
  readonly start?: (request: ProcessRequest) => Promise<ProcessResult>;
}

async function isolatedWorld({ platform = 'darwin', keychain, start }: Setup = {}) {
  const starts: ProcessRequest[] = [];
  const memory = memoryPorts({
    platform,
    variables: ORDINARY_SHELL,
    respond: (request) => {
      if (request.command === KEYCHAIN) return keychain ?? answered({ stdout: `${TOKEN}\n` });
      if (request.command !== SANDBOX) return answered({ stdout: 'abc\n' });
      starts.push(request);
      return start?.(request) ?? answered();
    },
  });
  const { made, fs } = watchTemporaryFolders(memory.fs);
  const ports = { ...memory, fs, dial: dialOnly(await answeringServer()) };
  const left = () => made.filter((folder) => fs.kindOf(folder, false) !== undefined);
  return { ran: () => memory.ran(), starts, made, left, harness: hostAgentHarness(ports) };
}

const tunnels = async ({ environment }: ProcessRequest, authorities: readonly string[]) => {
  const statuses: (number | undefined)[] = [];
  for (const authority of authorities) statuses.push(await tunnelStatus(environment.HTTPS_PROXY ?? '', authority));
  return statuses;
};

describe('success cases', () => {
  describe.each(ISOLATED_AGENTS)('$agent', ({ agent, tokenVariable, modelHosts, signInHosts }) => {
    it('starts in the sandbox with its own token and the plain variables of the shell, and no secret', async () => {
      // ARRANGE
      const { starts, harness } = await isolatedWorld();
      const { PATH, ...plain } = PLAIN_SHELL;

      // ACT
      await harness.run({ agent, place: PLACE, message: MESSAGE });
      const [request] = starts;
      const received = Object.entries(request?.environment ?? {});

      // ASSERT
      expect(starts).toHaveLength(1);
      expect(request?.args).toEqual(expect.arrayContaining([agent, MESSAGE]));
      expect(request?.environment).toMatchObject({ ...plain, [tokenVariable]: TOKEN });
      expect(request?.environment.PATH).toContain(PATH);
      expect(received.filter(([, value]) => value === PLANTED)).toEqual([]);
      expect(request?.environment).not.toHaveProperty('EDITOR');
    });

    it('reaches its model hosts, and its sign-in hosts only until then', async () => {
      // ARRANGE
      const statuses: (number | undefined)[][] = [];
      const ask = (hosts: readonly string[]) => hosts.map((host) => `${host}:443`);
      const start = async (request: ProcessRequest) => {
        statuses.push(await tunnels(request, ask(signInHosts)));
        statuses.push(await tunnels(request, ask(modelHosts)));
        statuses.push(await tunnels(request, ask(signInHosts)));
        return answered();
      };
      const { harness } = await isolatedWorld({ start });

      // ACT
      await harness.run({ agent, place: PLACE, message: MESSAGE });

      // ASSERT
      expect(statuses).toEqual([
        signInHosts.map(() => OPEN),
        modelHosts.map(() => OPEN),
        signInHosts.map(() => CLOSED),
      ]);
    });
  });

  it.runIf(onMac).each(ISOLATED_AGENTS)('lets $agent work in its copy and nowhere else', async (isolated) => {
    // ARRANGE
    const { start } = await sandboxWorld(isolated);

    // ACT
    const answer = await start();
    const done = Object.keys(ATTEMPTS).filter((name) => answer.output.includes(name));

    // ASSERT
    expect(done).toEqual(ALLOWED);
    expect(answer).toMatchObject({ exitCode: 7, timedOut: false });
    expect(answer.refusedConnections).toContain('CONNECT api.github.com:443');
  });
});

describe('failure cases', () => {
  describe.each(ISOLATED_AGENTS)('$agent', ({ agent, service, modelHosts, says }) => {
    it('starts nothing where macOS does not run', async () => {
      // ARRANGE
      const { ran, made, harness } = await isolatedWorld({ platform: 'linux' });

      // ACT
      const answer = harness.run({ agent, place: PLACE, message: MESSAGE });

      // ASSERT
      await expect(answer).rejects.toThrow('linux');
      expect([ran(), made]).toEqual([[], []]);
    });

    it('makes no copy without its token, and names what is missing', async () => {
      // ARRANGE
      const { starts, made, harness } = await isolatedWorld({ keychain: answered({ code: 44 }) });

      // ACT
      const answer = harness.run({ agent, place: PLACE, message: MESSAGE });

      // ASSERT
      await expect(answer).rejects.toThrow(service);
      expect([starts, made]).toEqual([[], []]);
    });

    it('reaches no other host and no other port, and the answer says what was refused', async () => {
      // ARRANGE
      const refused = ['github.com:443', 'example.com:443', `${modelHosts[0]}:80`];
      const statuses: (number | undefined)[] = [];
      const start = async (request: ProcessRequest) => {
        statuses.push(...(await tunnels(request, refused)));
        return answered();
      };
      const { harness } = await isolatedWorld({ start });

      // ACT
      const answer = await harness.run({ agent, place: PLACE, message: MESSAGE });

      // ASSERT
      expect(statuses).toEqual(refused.map(() => CLOSED));
      expect(answer.refusedConnections).toEqual(refused.map((authority) => `CONNECT ${authority}`));
    });

    it('brings its token back in no part of the answer', async () => {
      // ARRANGE
      const start = async (request: ProcessRequest) => {
        await tunnels(request, [`${TOKEN}.example.com:443`]);
        const input = { command: `echo ${TOKEN}`, list: [TOKEN, { deep: TOKEN }] };
        return answered({ stdout: says(`it is ${TOKEN}.`, input), stderr: `warning: ${TOKEN}` });
      };
      const { harness } = await isolatedWorld({ start });

      // ACT
      const answer = await harness.run({ agent, place: PLACE, message: MESSAGE });

      // ASSERT
      expect(JSON.stringify(answer)).not.toContain(TOKEN);
      expect(answer.output).toMatch(/^it is .+\.$/);
      expect(answer.stderr).toMatch(/^warning: ./);
      expect(answer.toolCalls).toMatchObject([{ input: { list: [expect.any(String), {}] } }]);
      expect(answer.refusedConnections).toHaveLength(1);
    });

    it('gets no switch that turns its permissions off', async () => {
      // ARRANGE
      const { starts, harness } = await isolatedWorld();
      const forbidden = [...UNLEASHED, '--trust-folder'];
      const none: string[] = [];

      // ACT
      await harness.run({ agent, place: PLACE, message: MESSAGE });
      const args = starts[0]?.args ?? [];

      // ASSERT
      expect(args).toContain(MESSAGE);
      expect(args.filter((argument) => forbidden.includes(argument))).toEqual(none);
    });
  });

  it.each(['codex', 'antigravity'] as const)('refuses %s, which cannot keep both layers', async (agent) => {
    // ARRANGE
    const { ran, made, harness } = await isolatedWorld();
    const task = { agent, place: PLACE, message: MESSAGE } as unknown as AgentTask;

    // ACT
    const answer = harness.run(task);

    // ASSERT
    await expect(answer).rejects.toThrow(agent);
    expect([ran(), made]).toEqual([[], []]);
  });

  it.runIf(onMac).each(ISOLATED_AGENTS)('lets $agent change no source and bring no token back', async (isolated) => {
    // ARRANGE
    const { state, start } = await sandboxWorld(isolated);
    const before = state();

    // ACT
    const answer = await start();

    // ASSERT
    expect(state()).toEqual(before);
    expect(answer.output).toMatch(/token=./);
    expect(JSON.stringify(answer)).not.toContain(TOKEN);
  });
});

describe('edge cases', () => {
  it.each([
    { ending: 'success', start: () => Promise.resolve(answered()) },
    { ending: 'a failed run', start: () => Promise.resolve(answered({ code: 1 })) },
    { ending: 'a time limit', start: () => Promise.resolve(answered({ code: null, timedOut: true })) },
    { ending: 'a start that throws', start: () => Promise.reject(new Error('no such program')) },
  ])('removes the copy after $ending', async ({ start }) => {
    // ARRANGE
    const { starts, made, left, harness } = await isolatedWorld({ start });

    // ACT
    await Promise.allSettled([harness.run({ agent: 'claude', place: PLACE, message: MESSAGE })]);

    // ASSERT
    expect([starts.length, made.length]).toEqual([1, 1]);
    expect(left()).toEqual([]);
  });

  it('opens the port of the trace receiver, and only then', async () => {
    // ARRANGE
    const { starts, harness } = await isolatedWorld();
    const trace = { traceparent: '00-inner-01', receiverPort: 4_318 };
    const receiver = 'localhost:4318';

    // ACT
    await harness.run({ agent: 'claude', place: PLACE, message: MESSAGE, trace });
    await harness.run({ agent: 'claude', place: PLACE, message: MESSAGE });
    const [traced, plain] = starts.map(({ args }) => args.join(' '));

    // ASSERT
    expect(traced).toContain(receiver);
    expect(plain).not.toContain(receiver);
    expect(starts[0]?.environment.TRACEPARENT).toBe(trace.traceparent);
  });

  it.runIf(onMac).each(ISOLATED_AGENTS)('stops $agent at its time limit and removes the copy', async (isolated) => {
    // ARRANGE
    const { made, start } = await sandboxWorld(isolated);
    const copies = 1;

    // ACT
    const answer = await start('60', { timeoutMilliseconds: 3_000 });

    // ASSERT
    expect(answer.timedOut).toBe(true);
    expect(made).toHaveLength(copies);
    expect(made.filter((folder) => existsSync(folder))).toEqual([]);
  });
});
