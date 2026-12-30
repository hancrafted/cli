import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type Outcome } from '../../suites/acceptance/support/hancrafted.ts';
import { runScript, smallProject } from '../../suites/acceptance/support/project.ts';

const X86_64 = 0x3e;
const ARM_64 = 0xb7;
const ELF = [0x7f, 0x45, 0x4c, 0x46];
const MACH_O = [0xcf, 0xfa, 0xed, 0xfe];

function headerOf(magic: readonly number[], machine: number, bits = 64): Uint8Array {
  const bytes = new Uint8Array(64);
  bytes.set(magic);
  bytes[4] = bits / 32;
  bytes[18] = machine;
  return bytes;
}

function checkAsset(bytes: Uint8Array): Outcome {
  const cwd = smallProject({});
  const asset = join(cwd, 'asset');
  writeFileSync(asset, bytes);
  return runScript('check:linux-asset', { cwd, args: [asset] });
}

describe('success cases', () => {
  it('accepts a binary for Linux on x64', () => {
    // ARRANGE
    const bytes = headerOf(ELF, X86_64);

    // ACT
    const outcome = checkAsset(bytes);

    // ASSERT
    expect(outcome.status).toBe(0);
  });
});

describe('failure cases', () => {
  it.each([
    ['macOS', headerOf(MACH_O, X86_64)],
    ['Linux on arm64', headerOf(ELF, ARM_64)],
    ['32 bits', headerOf(ELF, X86_64, 32)],
  ])('refuses a binary for %s', (_label, bytes) => {
    // ARRANGE
    const refused = 1;

    // ACT
    const outcome = checkAsset(bytes);

    // ASSERT
    expect(outcome.status).toBe(refused);
  });
});

describe('edge cases', () => {
  it('fails when the build left no binary', () => {
    // ARRANGE
    const cwd = smallProject({});

    // ACT
    const outcome = runScript('check:linux-asset', { cwd });

    // ASSERT
    expect(outcome.status).not.toBe(0);
  });
});
