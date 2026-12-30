import { hostAgentHarness, nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, AgentName, ProcessResult } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { temporaryFolder, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { RECORDED_AGENTS } from './support/agent-streams.ts';

const PLACE = { kind: 'folder', root: '/work' as AbsolutePath } as const;
const MESSAGE = 'count the words';
const REMEDY = 'opt in first';

const SHELL = {
  PATH: '/bin',
  GIT_DIR: '/outer/.git',
  GIT_AUTHOR_NAME: 'outer',
  CLAUDECODE: '1',
  TRACEPARENT: '00-outer-01',
  OTEL_EXPORTER_OTLP_ENDPOINT: 'https://outer.invalid',
  OTEL_EXPORTER_OTLP_HEADERS: 'authorization=outer',
};

const UNLEASHED = [
  '--dangerously-skip-permissions',
  '--dangerously-bypass-approvals-and-sandbox',
  '--allow-all',
  '--allow-all-tools',
  '--allow-all-paths',
  '--yolo',
  'bypassPermissions',
  'danger-full-access',
];

function memoryHarness(result: Partial<ProcessResult> = {}, settings = {}) {
  const ports = memoryPorts({
    variables: SHELL,
    respond: () => ({ code: 0, stdout: '', stderr: '', milliseconds: 0, ...result }),
  });
  return { ports, harness: hostAgentHarness(ports, settings) };
}

describe('success cases', () => {
  describe.each(RECORDED_AGENTS)('$agent', ({ agent, command, skillFolder, effortFlag, success, toolCall }) => {
    it('answers with every message of the main conversation and with the tool calls', async () => {
      // ARRANGE
      const { harness } = memoryHarness({ stdout: `a warning\n${success}`, stderr: 'noise' });
      const expected = { output: 'Reading.\n\nWhich one?', exitCode: 0, stderr: 'noise', timedOut: false };

      // ACT
      const answer = await harness.run({ agent, place: PLACE, message: MESSAGE });

      // ASSERT
      expect(answer).toMatchObject(expected);
      expect(answer.toolCalls).toEqual([toolCall]);
    });

    it('starts its command in the folder with the message, the model and the effort of the task', async () => {
      // ARRANGE
      const { ports, harness } = memoryHarness();
      const task = { agent, place: PLACE, message: MESSAGE, model: 'a-model', effort: 'low' };
      const limits = { timeoutMilliseconds: 1_000, environment: { ADDED: 'yes' } };

      // ACT
      await harness.run({ ...task, ...limits });
      const [started] = ports.ran();
      const options = started?.args.join(' ');

      // ASSERT
      expect(started).toMatchObject({ command, cwd: PLACE.root, timeoutMilliseconds: 1_000 });
      expect(started?.args).toContain(MESSAGE);
      expect(options).toContain('--model a-model');
      expect(options).toContain(`${effortFlag} low`);
      expect(started?.environment.ADDED).toBe('yes');
    });

    it('starts the program that the settings name instead of its own', async () => {
      // ARRANGE
      const program = '/stand-in';
      const { ports, harness } = memoryHarness({}, { binaries: { [agent]: program }, realCliRemedy: REMEDY });

      // ACT
      await harness.run({ agent, place: PLACE, message: MESSAGE });

      // ASSERT
      expect(ports.ran().map((request) => request.command)).toEqual([program]);
      expect(harness.traits(agent).refusal).toBeUndefined();
    });

    it('says where its skills belong and that its tool calls can be seen', () => {
      // ARRANGE
      const { harness } = memoryHarness();
      const expected = { skillFolder, toolCallsObserved: true };

      // ACT
      const traits = harness.traits(agent);

      // ASSERT
      expect(traits).toMatchObject(expected);
    });
  });

  it('runs the stand-in agent of this package for real, without a model', async () => {
    // ARRANGE
    const root = temporaryFolder() as AbsolutePath;
    writeFiles(root, { 'NOTE.md': 'a note\n', '.claude/skills/demo/SKILL.md': 'a skill\n' });
    const ports = nodePorts(treeAssets(sourceTreeRoot()));
    const harness = hostAgentHarness(ports, { realCliRemedy: REMEDY });
    const output = `skill=a skill note=a note msg=${MESSAGE}`;

    // ACT
    const answer = await harness.run({ agent: 'fake', place: { kind: 'folder', root }, message: MESSAGE });

    // ASSERT
    expect(answer).toMatchObject({ output, exitCode: 0, toolCalls: [{ name: 'Write' }] });
    expect(ports.fs.read(`${root}/out/result.md` as AbsolutePath)).toMatchObject({ kind: 'text' });
  });

  it.each(['claude', 'copilot'] as const)('asks %s as a judge in an empty folder that it removes', async (agent) => {
    // ARRANGE
    const seen: unknown[] = [];
    const nothing: unknown[] = [];
    const ports = memoryPorts({
      respond: ({ cwd }) => {
        seen.push(ports.fs.list(cwd));
        return { code: 0, stdout: 'verdict: good', stderr: '', milliseconds: 0 };
      },
    });

    // ACT
    const reply = await hostAgentHarness(ports).ask({ agent, message: MESSAGE });
    const [started] = ports.ran();

    // ASSERT
    expect(reply).toMatchObject({ output: 'verdict: good', exitCode: 0, timedOut: false });
    expect(started?.command).toBe(agent);
    expect(started?.args).toContain(MESSAGE);
    expect(seen).toEqual([nothing]);
    expect(ports.fs.kindOf(started?.cwd ?? PLACE.root, false)).toBeUndefined();
  });

  it.each(['claude', 'copilot'] as const)('sends the trace of %s to the receiver of the run', async (agent) => {
    // ARRANGE
    const { ports, harness } = memoryHarness();
    const trace = { traceparent: '00-inner-01', receiverPort: 4_318, runId: 'run-7' };
    const expected = {
      TRACEPARENT: '00-inner-01',
      OTEL_EXPORTER_OTLP_ENDPOINT: 'http://127.0.0.1:4318',
      OTEL_RESOURCE_ATTRIBUTES: 'eval.run_id=run-7',
    };

    // ACT
    await harness.run({ agent, place: PLACE, message: MESSAGE, trace });

    // ASSERT
    expect(ports.ran()[0]?.environment).toMatchObject(expected);
    expect(ports.ran()[0]?.environment).not.toHaveProperty('OTEL_EXPORTER_OTLP_HEADERS');
  });
});

describe('failure cases', () => {
  describe.each(RECORDED_AGENTS)('$agent', ({ agent, ban, failure, cutOff }) => {
    it('answers with the error of a failed run, and with no output for a run that was cut off', async () => {
      // ARRANGE
      const failed = memoryHarness({ stdout: failure, code: 1 });
      const stopped = memoryHarness({ stdout: cutOff, code: null, timedOut: true });
      const task = { agent, place: PLACE, message: MESSAGE };

      // ACT
      const answers = [await failed.harness.run(task), await stopped.harness.run(task)];

      // ASSERT
      expect(answers).toMatchObject([
        { output: 'error: limit reached', exitCode: 1, timedOut: false },
        { output: '', timedOut: true },
      ]);
      expect(answers[1]?.exitCode).not.toBe(0);
    });

    it('starts no real agent without the consent that the settings ask for', async () => {
      // ARRANGE
      const { ports, harness } = memoryHarness({}, { realCliRemedy: REMEDY });

      // ACT
      const answer = harness.run({ agent, place: PLACE, message: MESSAGE });

      // ASSERT
      await expect(answer).rejects.toThrow(REMEDY);
      expect(harness.traits(agent).refusal).toContain(REMEDY);
      expect(ports.ran()).toEqual([]);
    });

    it('keeps its limits: a ban on publishing and no switch that turns its permissions off', async () => {
      // ARRANGE
      const { ports, harness } = memoryHarness();
      const none: string[] = [];

      // ACT
      await harness.run({ agent, place: PLACE, message: MESSAGE });
      const args = ports.ran()[0]?.args ?? [];

      // ASSERT
      expect(args.join(' ')).toContain(ban);
      expect(args.filter((argument) => UNLEASHED.includes(argument))).toEqual(none);
    });
  });

  it('asks no real judge without the consent that the settings ask for', async () => {
    // ARRANGE
    const { ports, harness } = memoryHarness({}, { realCliRemedy: REMEDY });

    // ACT
    const reply = harness.ask({ agent: 'claude', message: MESSAGE });

    // ASSERT
    await expect(reply).rejects.toThrow(REMEDY);
    expect(ports.ran()).toEqual([]);
  });
});

describe('edge cases', () => {
  it.each(['claude', 'copilot', 'codex', 'antigravity', 'fake'] satisfies AgentName[])(
    'hides from %s the repository, the session and the trace that this program runs in',
    async (agent) => {
      // ARRANGE
      const ports = memoryPorts({ variables: SHELL, assets: { 'packages/host/assets/fake-cli.sh': 'exit 0' } });
      const outer = Object.keys(SHELL).filter((name) => name !== 'PATH');
      const environment = { GIT_DIR: '/given/.git' };

      // ACT
      await hostAgentHarness(ports).run({ agent, place: PLACE, message: MESSAGE, environment });
      const names = Object.keys(ports.ran()[0]?.environment ?? {});

      // ASSERT
      expect(names).toContain('PATH');
      expect(names.filter((name) => outer.includes(name))).toEqual([]);
    },
  );

  it('sets a time limit for an agent and for a judge when nobody names one', async () => {
    // ARRANGE
    const { ports, harness } = memoryHarness();

    // ACT
    await harness.run({ agent: 'claude', place: PLACE, message: MESSAGE });
    await harness.ask({ agent: 'claude', message: MESSAGE });
    const limits = ports.ran().map(({ timeoutMilliseconds }) => timeoutMilliseconds);

    // ASSERT
    expect(limits).toEqual([expect.any(Number), expect.any(Number)]);
  });
});
