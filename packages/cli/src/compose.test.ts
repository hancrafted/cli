import { memoryPorts, type MemorySeed } from '@hancrafted/host/testing';
import type { AbsolutePath, Io } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { compose } from './compose.ts';

const cwd = '/project' as AbsolutePath;
const files = { '/project/package.json': '{}', '/project/node_modules/.bin/vitest': '#!/bin/sh' };

const io: Io = { out: () => undefined, err: () => undefined, readStdin: async () => '' };

describe('success cases', () => {
  describe('compose', () => {
    it('lists every command the kernel names, in one registered command each', () => {
      // ARRANGE
      const expected = ['markdown', 'verify'];
      // ACT
      const actual = compose(memoryPorts()).map((command) => command.name);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('wires verify to a pool that grants a test step all cores but one', async () => {
      // ARRANGE
      const seed: MemorySeed = { files, cores: 8, directories: ['/project/node_modules'] };
      const ports = memoryPorts(seed);
      const verify = compose(ports).find((command) => command.name === 'verify');
      // ACT
      await verify?.run(['unit'], io, cwd);
      // ASSERT
      const vitest = ports.ran().find((request) => request.command === 'vitest');
      expect(vitest?.args).toContain('--maxWorkers=7');
    });
  });
});

describe('failure cases', () => {
  describe('compose', () => {
    it('gives each command a distinct name', () => {
      // ARRANGE
      const names = compose(memoryPorts()).map((command) => command.name);
      // ACT
      const actual = new Set(names).size;
      // ASSERT
      expect(actual).toBe(names.length);
    });
  });
});

describe('edge cases', () => {
  describe('compose', () => {
    it('builds a fresh pool per composition, so two runs never share a load measurement', async () => {
      // ARRANGE
      const ports = memoryPorts({ files, cores: 4 });
      // ACT
      const first = compose(ports);
      const second = compose(ports);
      // ASSERT
      expect(first[1]).not.toBe(second[1]);
    });
  });
});
