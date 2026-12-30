import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import type { AbsolutePath, AgentHarness, AgentTask } from '@hancrafted/kernel';
import { nodePorts } from '../node-ports.impure.ts';
import { treeAssets } from '../node-assets.impure.ts';
import { sourceTreeRoot } from '../source-tree.impure.ts';
import { hostAgentHarness } from './host-agent-harness.impure.ts';
import { memoryAgentHarness } from './memory-agent-harness.impure.ts';

interface Given {
  readonly reply: string;
  readonly exitCode: number;
}

interface Subject {
  readonly name: string;
  create(given: Given): { harness: AgentHarness; task: AgentTask };
}

const root = realpathSync(mkdtempSync(join(tmpdir(), 'agent-harness-'))) as AbsolutePath;

const task: AgentTask = { agent: 'fake', message: 'label this', place: { kind: 'folder', root } };

const SUBJECTS: readonly Subject[] = [
  {
    name: 'hostAgentHarness with the fake agent',
    create: ({ reply, exitCode }) => ({
      harness: hostAgentHarness(nodePorts(treeAssets(sourceTreeRoot()))),
      task: { ...task, environment: { FAKE_CLI_REPLY: reply, FAKE_CLI_EXIT: String(exitCode) } },
    }),
  },
  {
    name: 'memoryAgentHarness',
    create: ({ reply, exitCode }) => ({
      harness: memoryAgentHarness({ run: () => ({ output: reply, exitCode }) }),
      task,
    }),
  },
];

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe('success cases', () => {
  it.each(SUBJECTS)('answers a run of $name with what the agent replied', async (subject) => {
    // ARRANGE
    const given = { reply: 'the reply', exitCode: 0 };
    const expected = { output: given.reply, exitCode: 0, timedOut: false };
    const { harness, task: run } = subject.create(given);
    // ACT
    const answer = await harness.run(run);
    // ASSERT
    expect(answer).toMatchObject(expected);
  });
});

describe('failure cases', () => {
  it.each(SUBJECTS)('resolves, not rejects, when the agent of $name ends with another code', async (subject) => {
    // ARRANGE
    const given = { reply: 'half done', exitCode: 3 };
    const { harness, task: run } = subject.create(given);
    // ACT
    const answer = await harness.run(run);
    // ASSERT
    expect(answer).toMatchObject({ output: given.reply, exitCode: given.exitCode });
  });
});

describe('edge cases', () => {
  it.each(SUBJECTS)('names the efforts and the context windows of $name as lists', (subject) => {
    // ARRANGE
    const { harness } = subject.create({ reply: '', exitCode: 0 });
    // ACT
    const traits = harness.traits('fake');
    // ASSERT
    expect([traits.efforts, traits.contextWindows]).toEqual([[], []]);
  });
});
