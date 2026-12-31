import { hostAgentHarness } from '@hancrafted/host';
import { hostPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { temporaryFolder, writeFiles } from '../../../tooling/acceptance/hancrafted.ts';
import { agentCases, agentAnswerOf } from './support/agent-cases.ts';
import { ORDINARY_SHELL } from './support/shell.ts';

describe('success cases', () => {
  it.each(agentCases('agent-answer', 'success'))('$title', async (agentCase) => {
    // ARRANGE
    const { expected } = agentCase;

    // ACT
    const actual = await agentAnswerOf(agentCase);

    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each(agentCases('agent-answer', 'failure'))('$title', async (agentCase) => {
    // ARRANGE
    const { expected } = agentCase;

    // ACT
    const actual = await agentAnswerOf(agentCase);

    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('edge cases', () => {
  it.each(agentCases('agent-answer', 'edge'))('$title', async (agentCase) => {
    // ARRANGE
    const { expected } = agentCase;

    // ACT
    const actual = await agentAnswerOf(agentCase);

    // ASSERT
    expect(actual).toBe(expected);
  });

  it('runs the stand-in agent of this package for real, without a model', async () => {
    // ARRANGE
    const root = temporaryFolder() as AbsolutePath;
    writeFiles(root, { 'NOTE.md': 'a note\n', '.claude/skills/demo/SKILL.md': 'a skill\n' });
    const ports = hostPorts({ ...ORDINARY_SHELL, PATH: process.env.PATH });
    const harness = hostAgentHarness(ports, { realCliRemedy: 'opt in first' });
    const message = 'count the words';
    const output = `skill=a skill note=a note msg=${message}`;

    // ACT
    const answer = await harness.run({ agent: 'fake', place: { kind: 'folder', root }, message });

    // ASSERT
    expect(answer).toMatchObject({ output, exitCode: 0, toolCalls: [{ name: 'Write' }] });
    expect(ports.fs.read(`${root}/out/result.md` as AbsolutePath)).toMatchObject({ kind: 'text' });
  });
});
