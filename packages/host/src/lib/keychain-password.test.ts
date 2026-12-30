import type { AbsolutePath, ProcessResult } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { keychainPassword } from './keychain-password.impure.ts';
import { memoryPorts } from './memory-ports.impure.ts';

const entry = { service: 'made-up-service', cwd: '/project' as AbsolutePath };

const answering = (answer: Partial<ProcessResult>, platform = 'darwin') =>
  memoryPorts({ platform, respond: () => ({ code: 0, stdout: '', stderr: '', milliseconds: 1, ...answer }) });

describe('success cases', () => {
  it('gives the password of the entry without the line break that security prints', async () => {
    // ARRANGE
    const ports = answering({ stdout: 'made-up-password\n' });
    // ACT
    const actual = await keychainPassword(ports, entry);
    // ASSERT
    expect(actual).toBe('made-up-password');
    expect(ports.ran()).toMatchObject([
      {
        command: '/usr/bin/security',
        args: ['find-generic-password', '-s', 'made-up-service', '-w'],
        output: 'capture',
        timeoutMilliseconds: 60_000,
      },
    ]);
  });
});

describe('failure cases', () => {
  it.each([
    ['the entry is missing or access was refused', { code: 44, stderr: 'could not be found' }],
    ['the entry is empty', { stdout: '\n' }],
    ['the answer is more than one word', { stdout: 'two words\n' }],
  ])('gives nothing when %s', async (_what, answer) => {
    // ARRANGE
    const ports = answering(answer);
    // ACT
    const actual = await keychainPassword(ports, entry);
    // ASSERT
    expect(actual).toBeUndefined();
  });
});

describe('edge cases', () => {
  it('starts no program on a system without the keychain', async () => {
    // ARRANGE
    const ports = answering({ stdout: 'made-up-password\n' }, 'linux');
    // ACT
    const actual = await keychainPassword(ports, entry);
    // ASSERT
    expect([actual, ports.ran()]).toEqual([undefined, []]);
  });
});
