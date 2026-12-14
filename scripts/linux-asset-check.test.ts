import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { elfProblems } from './linux-asset-check.ts';

const header = (machine: number, bitClass = 2, magic = [0x7f, 0x45, 0x4c, 0x46]): Uint8Array => {
  const bytes = new Uint8Array(64);
  bytes.set(magic);
  bytes[4] = bitClass;
  bytes[18] = machine & 0xff;
  bytes[19] = machine >> 8;
  return bytes;
};

describe('success cases', () => {
  describe('elfProblems', () => {
    it('passes when the file is a 64-bit x86-64 ELF file', () => {
      // ARRANGE
      const bytes = header(0x3e);
      // ACT
      const problems = elfProblems(bytes);
      // ASSERT
      expect(problems).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('elfProblems', () => {
    it('fails when the file is a Mach-O binary of the host', () => {
      // ARRANGE
      const bytes = new Uint8Array([0xcf, 0xfa, 0xed, 0xfe, 0, 0, 0, 0]);
      // ACT
      const problems = elfProblems(bytes);
      // ASSERT
      expect(problems).toEqual(['it is not an ELF file']);
    });

    it('fails when the ELF file is for arm64', () => {
      // ARRANGE
      const bytes = header(0xb7);
      // ACT
      const problems = elfProblems(bytes);
      // ASSERT
      expect(problems).toEqual(['its machine is 0xb7, not x86-64']);
    });

    it('fails when the ELF file is 32-bit', () => {
      // ARRANGE
      const bytes = header(0x3e, 1);
      // ACT
      const problems = elfProblems(bytes);
      // ASSERT
      expect(problems).toEqual(['it is not a 64-bit ELF file']);
    });
  });
});

describe('edge cases', () => {
  describe('the cross-compile script', () => {
    it('writes the asset name the generated install step downloads', () => {
      // ARRANGE
      const scripts = JSON.parse(readFileSync(resolve('package.json'), 'utf8')).scripts as Record<string, string>;
      // ACT
      const build = scripts['build:bin:linux-x64'];
      // ASSERT
      expect(build).toContain('--target=bun-linux-x64');
      expect(build).toContain('--outfile dist/hancrafted-linux-x64');
    });

    it('is built and checked by the verify build plan', () => {
      // ARRANGE
      const config = JSON.parse(readFileSync(resolve('harness.config.json'), 'utf8')) as {
        extraVerifySteps: { name: string; plans: string[]; args: string[] }[];
      };
      // ACT
      const steps = config.extraVerifySteps
        .filter((step) => step.plans.includes('build'))
        .map((step) => step.args.join(' '));
      // ASSERT
      expect(steps).toContain('run -s build:bin:linux-x64');
      expect(steps).toContain('run -s check:linux-asset');
    });
  });
});
