import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, ProcessEnvironment } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import type { SkillInstall } from '../skill-install.types.ts';
import { runCopilotJudge } from './copilot-judge.ts';
import { copilotAgent } from './copilot.ts';

const SKILLS = 'COPILOT_SKILLS_DIRS';
const INSTRUCTIONS = 'COPILOT_CUSTOM_INSTRUCTIONS_DIRS';
const SHELL = {
  PATH: '/bin',
  COPILOT_GITHUB_TOKEN: 'token',
  [SKILLS]: '~/my-skills',
  [INSTRUCTIONS]: '~/my-instructions',
};
const RECEIVER_PORT = 49_321;

const operatorPorts = () =>
  memoryPorts({
    variables: SHELL,
    respond: ({ command, args }, files) => {
      if (command === 'tar') files.write(`${args[3]}/skills/refine/SKILL.md`, '---\n');
      return { code: 0, stdout: '', stderr: '', milliseconds: 0 };
    },
  });

const environmentOfCopilot = (ports: ReturnType<typeof operatorPorts>): ProcessEnvironment | undefined =>
  ports.ran().find(({ command }) => command === 'copilot')?.environment;

async function agentEnvironment(install: SkillInstall): Promise<ProcessEnvironment | undefined> {
  const ports = operatorPorts();
  const agent = copilotAgent(ports, { repo: '/repo' as AbsolutePath, receiverPort: RECEIVER_PORT });
  await agent.run({ message: 'hi', install, ref: 'HEAD' });
  return environmentOfCopilot(ports);
}

describe('success cases', () => {
  it('keeps the rest of the shell environment for a run with a collection', async () => {
    // ARRANGE
    const kept = { PATH: SHELL.PATH, COPILOT_GITHUB_TOKEN: SHELL.COPILOT_GITHUB_TOKEN };

    // ACT
    const environment = await agentEnvironment({ kind: 'collection', folder: 'skills/principles', except: [] });

    // ASSERT
    expect(environment).toMatchObject(kept);
  });
});

describe('failure cases', () => {
  it('hands a run with a collection no folder of personal skills or instructions', async () => {
    // ARRANGE
    const install: SkillInstall = { kind: 'collection', folder: 'skills/principles', except: [] };

    // ACT
    const environment = await agentEnvironment(install);

    // ASSERT
    expect(environment).not.toHaveProperty(SKILLS);
    expect(environment).not.toHaveProperty(INSTRUCTIONS);
  });

  it('hands the judge no folder of personal skills or instructions', async () => {
    // ARRANGE
    const ports = operatorPorts();

    // ACT
    await runCopilotJudge(ports, 'grade this', {});
    const environment = environmentOfCopilot(ports);

    // ASSERT
    expect(environment).toMatchObject({ PATH: SHELL.PATH });
    expect(environment).not.toHaveProperty(SKILLS);
    expect(environment).not.toHaveProperty(INSTRUCTIONS);
  });
});

describe('edge cases', () => {
  it('leaves the environment of a run with a single skill as it was', async () => {
    // ARRANGE
    const install: SkillInstall = { kind: 'single', skill: 'refine' };

    // ACT
    const environment = await agentEnvironment(install);

    // ASSERT
    expect(environment).toEqual(SHELL);
  });
});
