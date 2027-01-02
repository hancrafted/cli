import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { SECTIONS } from './compose.impure.ts';
import { readCallConfig } from './project-config.impure.ts';

const cwd = '/project' as AbsolutePath;

async function foldersFor(config: string) {
  const { fs } = memoryPorts({ files: { '/project/hancrafted.config.yaml': config } });
  const { init, evals } = await readCallConfig({ fs, cwd, command: 'init', named: undefined }, SECTIONS);
  return { init: init?.suiteFolders, evals: evals?.suiteFolders };
}

describe('success cases', () => {
  it('hands init the folders that hancrafted evals reads', async () => {
    // ARRANGE
    const config = 'evals: { suiteFolders: [suites/] }';
    // ACT
    const actual = await foldersFor(config);
    // ASSERT
    expect(actual).toEqual({ init: ['suites/'], evals: ['suites/'] });
  });
});

describe('failure cases', () => {
  it('hands init no folders from a config that is refused', async () => {
    // ARRANGE
    const config = 'evals: { suiteFolders: [] }';
    // ACT
    const actual = await foldersFor(config);
    // ASSERT
    expect(actual.init).toBeUndefined();
  });
});

describe('edge cases', () => {
  it('hands init the default folder when the config names none', async () => {
    // ARRANGE
    const config = 'project: { baseBranch: main }';
    // ACT
    const actual = await foldersFor(config);
    // ASSERT
    expect(actual).toEqual({ init: ['evals/skills/'], evals: ['evals/skills/'] });
  });
});
