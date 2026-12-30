import { hostAgentHarness } from '@hancrafted/host';
import { hostPorts, memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, ProcessResult } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { temporaryFolder, writeFiles } from '../../../tooling/suites/acceptance/support/hancrafted.ts';
import { RECORDED_AGENTS } from './support/agent-streams.ts';
import { ORDINARY_SHELL } from './support/shell.ts';

const PLACE = { kind: 'folder', root: '/work' as AbsolutePath } as const;
const MESSAGE = 'count the words';
const REMEDY = 'opt in first';

function memoryHarness(result: Partial<ProcessResult> = {}, settings = {}) {
  const ports = memoryPorts({
    variables: ORDINARY_SHELL,
    respond: () => ({ code: 0, stdout: '', stderr: '', milliseconds: 0, ...result }),
  });
  return { ports, harness: hostAgentHarness(ports, settings) };
}

describe('success cases', () => {
  describe.each(RECORDED_AGENTS)('$agent', ({ agent, skillFolder, success, toolCall }) => {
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
    const ports = hostPorts({ ...ORDINARY_SHELL, PATH: process.env.PATH });
    const harness = hostAgentHarness(ports, { realCliRemedy: REMEDY });
    const output = `skill=a skill note=a note msg=${MESSAGE}`;

    // ACT
    const answer = await harness.run({ agent: 'fake', place: { kind: 'folder', root }, message: MESSAGE });

    // ASSERT
    expect(answer).toMatchObject({ output, exitCode: 0, toolCalls: [{ name: 'Write' }] });
    expect(ports.fs.read(`${root}/out/result.md` as AbsolutePath)).toMatchObject({ kind: 'text' });
  });
});

describe('failure cases', () => {
  describe.each(RECORDED_AGENTS)('$agent', ({ agent, failure, cutOff }) => {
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
  });
});

describe('edge cases', () => {
  it.each(RECORDED_AGENTS)('calls a run of $agent failed that a signal ended', async ({ agent, success }) => {
    // ARRANGE
    const { harness } = memoryHarness({ stdout: success, code: null });
    const succeeded = 0;

    // ACT
    const answer = await harness.run({ agent, place: PLACE, message: MESSAGE });

    // ASSERT
    expect(answer.exitCode).not.toBe(succeeded);
    expect(answer.timedOut).toBe(false);
  });
});
