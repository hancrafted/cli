import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath, FsRead } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { InvalidCall } from '../lib/invalid-call.pure.ts';
import { verifyConfig } from '../testing/project-settings.testing.ts';
import { configAt, readConfig } from './config.impure.ts';
import type { ReadSettings } from './project-settings.types.ts';

const cwd = '/project' as AbsolutePath;
const settings = { verify: verifyConfig(), baseBranch: undefined, documentFiles: [] };

function callWith(readSettings: ReadSettings, shown?: string) {
  const respond = ({ args }: { readonly args: readonly string[] }) => {
    const stdout = args[0] === 'show' ? shown : 'origin/trunk\n';
    return { code: stdout === undefined ? 128 : 0, stdout: stdout ?? '', stderr: '', milliseconds: 0 };
  };
  return { ports: memoryPorts({ respond }), cwd, readSettings };
}

async function seenAt(shown: string | undefined): Promise<FsRead | undefined> {
  let seen: FsRead | undefined;
  const readSettings: ReadSettings = async (readAt) => {
    seen = await readAt?.('hancrafted.config.yaml');
    return { kind: 'resolved', value: settings };
  };
  await configAt(callWith(readSettings, shown), 'abc');
  return seen;
}

describe('success cases', () => {
  it.each([
    ['the branch of the config', 'develop', 'develop'],
    ['the branch that git knows when the config names none', undefined, 'trunk'],
  ])('compares with %s', async (_name, baseBranch, expected) => {
    // ARRANGE
    const call = callWith(async () => ({ kind: 'resolved', value: { ...settings, baseBranch } }));
    // ACT
    const actual = await readConfig(call);
    // ASSERT
    expect(actual.baseBranch).toBe(expected);
  });
});

describe('failure cases', () => {
  it('throws every line of a refused config as an invalid call', async () => {
    // ARRANGE
    const call = callWith(async () => ({ kind: 'refused', lines: ['a:1: x', 'a:2: y'] }));
    // ACT
    const actual = readConfig(call);
    // ASSERT
    await expect(actual).rejects.toEqual(new InvalidCall('a:1: x\na:2: y'));
  });
});

describe('edge cases', () => {
  it('reads the file of a commit with its first blank lines, so that a line number stays right', async () => {
    // ARRANGE
    const text = '\n\nverify: {}\n';
    // ACT
    const actual = await Promise.all([seenAt(text), seenAt(undefined)]);
    // ASSERT
    expect(actual).toEqual([{ kind: 'text', text }, { kind: 'missing' }]);
  });
});
