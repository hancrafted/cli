import { chmodSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { memoryPorts } from './memory-ports.impure.ts';
import { nodeFs } from './node-fs.impure.ts';

let folder: string;

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'fs-mode-'));
});

afterEach(() => {
  rmSync(folder, { recursive: true, force: true });
});

const modeOnDisk = (name: string): number => statSync(join(folder, name)).mode & 0o777;

describe('success cases', () => {
  describe('nodeFs.write', () => {
    it('creates the file with the mode it is given', () => {
      // ARRANGE
      const path = join(folder, 'hook') as AbsolutePath;
      // ACT
      nodeFs.write(path, 'exit 0\n', 0o755);
      // ASSERT
      expect(modeOnDisk('hook')).toBe(0o755);
    });
  });

  describe('memory fs write', () => {
    it('records the mode so a test can read it back', () => {
      // ARRANGE
      const ports = memoryPorts({ directories: ['/project'] });
      // ACT
      ports.fs.write('/project/hook' as AbsolutePath, 'exit 0\n', 0o755);
      // ASSERT
      expect(ports.modeOf('/project/hook')).toBe(0o755);
    });
  });
});

describe('failure cases', () => {
  describe('nodeFs.write', () => {
    it('refuses to write under an absent folder and leaves no staging file', () => {
      // ARRANGE
      const path = join(folder, 'absent', 'hook') as AbsolutePath;
      // ACT
      const attempt = () => nodeFs.write(path, 'x', 0o755);
      // ASSERT
      expect(attempt).toThrow();
      expect(nodeFs.list(folder as AbsolutePath)).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('nodeFs.write', () => {
    it('keeps the mode of the file it replaces when none is given', () => {
      // ARRANGE
      const path = join(folder, 'script') as AbsolutePath;
      nodeFs.write(path, 'exit 0\r\n', 0o755);
      chmodSync(path, 0o750);
      // ACT
      nodeFs.write(path, 'exit 0\n');
      // ASSERT
      expect(modeOnDisk('script')).toBe(0o750);
      expect(nodeFs.read(path)).toEqual({ kind: 'text', text: 'exit 0\n' });
    });

    it('keeps the default mode when none is given', () => {
      // ARRANGE
      const path = join(folder, 'plain') as AbsolutePath;
      // ACT
      nodeFs.write(path, 'x');
      // ASSERT
      expect(modeOnDisk('plain') & 0o111).toBe(0);
    });
  });

  describe('memory fs write', () => {
    it('keeps the mode of the file it replaces when none is given', () => {
      // ARRANGE
      const ports = memoryPorts({ directories: ['/project'] });
      ports.fs.write('/project/hook' as AbsolutePath, 'exit 0\r\n', 0o755);
      // ACT
      ports.fs.write('/project/hook' as AbsolutePath, 'exit 0\n');
      // ASSERT
      expect(ports.modeOf('/project/hook')).toBe(0o755);
    });

    it('reports no mode for a file written without one and for a path that is no file', () => {
      // ARRANGE
      const ports = memoryPorts({ directories: ['/project'] });
      ports.fs.write('/project/plain' as AbsolutePath, 'x');
      // ACT
      const actual = [ports.modeOf('/project/plain'), ports.modeOf('/project')];
      // ASSERT
      expect(actual).toEqual([undefined, undefined]);
    });
  });
});
