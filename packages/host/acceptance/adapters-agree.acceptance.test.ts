import { join } from 'node:path';
import { nodePorts, treeAssets } from '@hancrafted/host';
import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, Ports, ProcessEnvironment } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { temporaryFolder, writeFiles } from '../../../tooling/acceptance/hancrafted.ts';
import { ADAPTERS } from './support/adapters.ts';
import { REFUSED, SPELLINGS_LINKS_AND_DATES, TOOLS_AND_PROCESSES } from './support/agreed-behaviour.ts';
import { LINKED_FOLDER } from './support/agreed-in-linked-folders.ts';

const { real: realWorld, memory: memoryWorld } = Object.fromEntries(ADAPTERS);

const runUnknownCommand = ({ proc }: Ports, command: string) =>
  proc.run({
    command,
    args: [],
    cwd: temporaryFolder() as AbsolutePath,
    environment: {} as ProcessEnvironment,
    output: 'capture',
  });

const ASSETS = { 'packs/a.md': 'alpha', 'other/b.md': 'bravo' };
const PREFIXES_OF_NO_ASSET = ['../', '../outside', 'packs/../', './packs/', '/packs/'];

function assetsOfSourceTree() {
  const folder = temporaryFolder();
  const root = join(folder, 'root') as AbsolutePath;
  writeFiles(root, ASSETS);
  writeFiles(folder, { 'outside.md': 'outside' });
  return treeAssets(root);
}

describe('success cases', () => {
  const agreed = [...LINKED_FOLDER, ...TOOLS_AND_PROCESSES];

  it.each(agreed)('real adapter: $title', async ({ answer, expected }) => {
    // ARRANGE
    const world = realWorld();

    // ACT
    const actual = await answer(world);

    // ASSERT
    expect(actual).toEqual(expected);
  });

  it.fails.each(agreed)('memory adapter: $title', async ({ answer, expected }) => {
    // ARRANGE
    const world = memoryWorld();

    // ACT
    const actual = await answer(world);

    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('failure cases', () => {
  it.each(REFUSED)('real adapter: $title', async ({ answer, expected }) => {
    // ARRANGE
    const world = realWorld();

    // ACT
    const actual = await answer(world);

    // ASSERT
    expect(actual).toEqual(expected);
  });

  it.fails.each(REFUSED)('memory adapter: $title', async ({ answer, expected }) => {
    // ARRANGE
    const world = memoryWorld();

    // ACT
    const actual = await answer(world);

    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('real adapter: rejects a command that nobody knows', async () => {
    // ARRANGE
    const command = 'no-such-command-anywhere';

    // ACT
    const result = runUnknownCommand(nodePorts(), command);

    // ASSERT
    await expect(result).rejects.toThrow(command);
  });

  it.fails('memory adapter: rejects a command that the test does not answer', async () => {
    // ARRANGE
    const command = 'no-such-command-anywhere';

    // ACT
    const result = runUnknownCommand(memoryPorts(), command);

    // ASSERT
    await expect(result).rejects.toThrow(command);
  });

  it.each(PREFIXES_OF_NO_ASSET)('memory assets: lists nothing for %s', (prefix) => {
    // ARRANGE
    const { assets } = memoryPorts({ assets: ASSETS });
    const nothing: unknown[] = [];

    // ACT
    const ids = assets.list(prefix);

    // ASSERT
    expect(ids).toEqual(nothing);
  });

  it.fails.each(PREFIXES_OF_NO_ASSET)('assets of a source tree: lists nothing for %s', (prefix) => {
    // ARRANGE
    const assets = assetsOfSourceTree();
    const nothing: unknown[] = [];

    // ACT
    const ids = assets.list(prefix);

    // ASSERT
    expect(ids).toEqual(nothing);
  });
});

describe('edge cases', () => {
  it.each(SPELLINGS_LINKS_AND_DATES)('real adapter: $title', async ({ answer, expected }) => {
    // ARRANGE
    const world = realWorld();

    // ACT
    const actual = await answer(world);

    // ASSERT
    expect(actual).toEqual(expected);
  });

  it.fails.each(SPELLINGS_LINKS_AND_DATES)('memory adapter: $title', async ({ answer, expected }) => {
    // ARRANGE
    const world = memoryWorld();

    // ACT
    const actual = await answer(world);

    // ASSERT
    expect(actual).toEqual(expected);
  });
});
