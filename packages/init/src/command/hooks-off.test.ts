import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { configFrom } from '../config/project-setup.testing.ts';
import type { IntegrationId } from '../plan/plan.types.ts';
import { hooksOffWarnings } from './hooks-off.impure.ts';

const CWD = '/project' as AbsolutePath;

const SILENT_IO: Io = { out: () => undefined, err: () => undefined, readStdin: async () => '' };

interface Project {
  hooksPath?: string;
  integrations?: IntegrationId[];
  variables?: Record<string, string>;
}

function warningsIn({ hooksPath, integrations = ['husky'], variables = {} }: Project): Promise<string[]> {
  const answer = (stdout: string) => ({ code: stdout === '' ? 1 : 0, stdout, stderr: '', milliseconds: 0 });
  const ports = memoryPorts({
    directories: [CWD, `${CWD}/.husky/_`],
    variables,
    respond: async ({ args }) => {
      if (args.includes('core.hooksPath')) return answer(hooksPath ?? '');
      return answer(args.includes('--show-toplevel') ? CWD : '');
    },
  });
  const session = { ports, cwd: CWD, io: SILENT_IO, version: '9.9.9', config: configFrom(undefined) };
  return hooksOffWarnings({ answers: { integrations }, facts: { gitFolder: '' } }, session);
}

describe('success cases', () => {
  it('says nothing when git runs the hooks from the husky folder', async () => {
    // ARRANGE
    const project = { hooksPath: '.husky/_' };
    // ACT
    const warnings = await warningsIn(project);
    // ASSERT
    expect(warnings).toEqual([]);
  });
});

describe('failure cases', () => {
  it('warns that commits are not checked when husky ran and set no hooks folder', async () => {
    // ARRANGE
    const consequence = 'commits and pushes are not checked';
    const fix = 'npm run prepare';
    // ACT
    const warnings = await warningsIn({});
    // ASSERT
    expect(warnings).toEqual([expect.stringContaining(consequence)]);
    expect(warnings).toEqual([expect.stringContaining(fix)]);
  });
});

describe('edge cases', () => {
  it.each([
    ['husky was not chosen', { integrations: ['oxlint'] satisfies IntegrationId[] }],
    ['HUSKY=0 turns the hooks off on purpose', { variables: { HUSKY: '0' } }],
  ])('says nothing when %s', async (_name, project) => {
    // ARRANGE
    // ACT
    const warnings = await warningsIn(project);
    // ASSERT
    expect(warnings).toEqual([]);
  });
});
