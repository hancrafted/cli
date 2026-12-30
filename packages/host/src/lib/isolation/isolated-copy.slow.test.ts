import { existsSync, lstatSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { AbsolutePath, ProcessResult } from '@hancrafted/kernel';
import { nodePorts } from '../node-ports.impure.ts';
import { madeUpRepository, temporaryFolder, writeFiles } from '../testing/made-up-repository.impure.ts';
import { copyOrigin, openCopyOfCommit } from './isolated-copy.impure.ts';
import { openIsolation } from './isolation.impure.ts';
import type { IsolatedCopy, IsolatedPlace } from './isolation.types.ts';

const onMac = process.platform === 'darwin';

const access = { hosts: [], signInHosts: [] };

const ports = nodePorts();

const cleanups: (() => unknown)[] = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function repositoryWith(files: Record<string, string>): AbsolutePath {
  const folder = temporaryFolder('isolated-copy-');
  cleanups.push(() => rmSync(folder, { recursive: true, force: true }));
  return madeUpRepository(folder, files);
}

async function prepare(repository: AbsolutePath): Promise<IsolatedCopy> {
  const { source } = await copyOrigin(ports, { repository, commit: 'HEAD' });
  const prepared = await openCopyOfCommit(ports, source);
  cleanups.push(() => prepared.remove());
  writeFiles(prepared.root, { 'node_modules/tool/run.sh': '#!/bin/sh\necho installed\n' });
  return prepared;
}

async function openFrom(repository: AbsolutePath, preparedCopy: AbsolutePath): Promise<IsolatedPlace> {
  const place = await openIsolation(ports, { repository, commit: 'HEAD', access, preparedCopy });
  cleanups.push(() => place.close());
  return place;
}

function runIn(place: IsolatedPlace, script: string): Promise<ProcessResult> {
  return ports.proc.run({
    ...place.wrap('/bin/bash', ['-c', script]),
    cwd: place.root,
    environment: ports.machine.baseEnvironment(place.environment.additions),
    output: 'capture',
  });
}

describe('success cases', () => {
  it.runIf(onMac)('opens a place that holds what the preparation added, links and modes as they were', async () => {
    // ARRANGE
    const repository = repositoryWith({ 'a.txt': 'committed' });
    const prepared = await prepare(repository);
    symlinkSync('../tool/run.sh', join(prepared.root, 'node_modules/tool/link'));
    // ACT
    const { root } = await openFrom(repository, prepared.root);
    // ASSERT
    expect(readFileSync(join(root, 'a.txt'), 'utf8')).toBe('committed');
    expect(readFileSync(join(root, 'node_modules/tool/run.sh'), 'utf8')).toContain('installed');
    expect(lstatSync(join(root, 'node_modules/tool/link')).isSymbolicLink()).toBe(true);
    expect(statSync(join(root, 'node_modules/tool/run.sh')).ino).not.toBe(
      statSync(join(prepared.root, 'node_modules/tool/run.sh')).ino,
    );
  });

  it.runIf(onMac)('keeps a change in the place away from the prepared folder', async () => {
    // ARRANGE
    const repository = repositoryWith({ 'a.txt': 'committed' });
    const prepared = await prepare(repository);
    const place = await openFrom(repository, prepared.root);
    // ACT
    const result = await runIn(place, 'echo changed > a.txt && mv node_modules moved');
    // ASSERT
    expect(result).toMatchObject({ code: 0, stderr: '' });
    expect(readFileSync(join(prepared.root, 'a.txt'), 'utf8')).toBe('committed');
    expect(existsSync(join(prepared.root, 'node_modules/tool/run.sh'))).toBe(true);
  });
});

describe('failure cases', () => {
  it.runIf(onMac)('refuses a prepared folder that is not there', async () => {
    // ARRANGE
    const repository = repositoryWith({ 'a.txt': 'committed' });
    const missing = join(repository, 'missing') as AbsolutePath;
    // ACT
    const actual = openIsolation(ports, { repository, commit: 'HEAD', access, preparedCopy: missing });
    // ASSERT
    await expect(actual).rejects.toThrow(/cannot isolate: cloning .*missing failed/);
  });

  it.runIf(onMac)('lets the place neither read nor write the prepared folder', async () => {
    // ARRANGE
    const repository = repositoryWith({ 'a.txt': 'committed' });
    const prepared = await prepare(repository);
    const place = await openFrom(repository, prepared.root);
    const script = `cat ${prepared.root}/a.txt || echo unread; echo x > ${prepared.root}/planted || echo unwritten`;
    // ACT
    const result = await runIn(place, script);
    // ASSERT
    expect(result.stdout).toBe('unread\nunwritten\n');
  });
});

describe('edge cases', () => {
  it.runIf(onMac)('starts with an empty temporary folder, whatever the preparation left in its own', async () => {
    // ARRANGE
    const repository = repositoryWith({ 'a.txt': 'committed' });
    const prepared = await prepare(repository);
    writeFileSync(join(prepared.temporary, 'left'), 'x');
    // ACT
    const place = await openFrom(repository, prepared.root);
    // ASSERT
    expect(ports.fs.list(place.temporary)).toEqual([]);
  });
});
