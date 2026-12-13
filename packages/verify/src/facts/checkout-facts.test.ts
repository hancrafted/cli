import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findViolations } from '../plan/preflight.pure.ts';
import { readCheckoutFacts } from './checkout-facts.impure.ts';

const ports = nodePorts();
let dir: AbsolutePath;

async function git(...args: string[]): Promise<void> {
  const environment = ports.machine.baseEnvironment();
  await ports.proc.run({ command: 'git', args, cwd: dir, environment, output: 'capture' });
}

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'harness-checkout-')) as AbsolutePath;
  await git('init', '--quiet');
  mkdirSync(path.join(dir, 'node_modules'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const violations = async () => findViolations(await readCheckoutFacts(ports, dir));
const ids = async (): Promise<string[]> => (await violations()).map((violation) => violation.id);

describe('success cases', () => {
  describe('readCheckoutFacts', () => {
    it('passes when husky points git at its hooks folder', async () => {
      // ARRANGE
      mkdirSync(path.join(dir, '.husky', '_'), { recursive: true });
      await git('config', 'core.hooksPath', '.husky/_');
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('readCheckoutFacts', () => {
    it('fails a symlinked node_modules', async () => {
      // ARRANGE
      rmSync(path.join(dir, 'node_modules'), { recursive: true });
      mkdirSync(path.join(dir, 'elsewhere'));
      symlinkSync(path.join(dir, 'elsewhere'), path.join(dir, 'node_modules'), 'junction');
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual(['node-modules-symlink']);
    });

    it('fails a missing node_modules', async () => {
      // ARRANGE
      rmSync(path.join(dir, 'node_modules'), { recursive: true });
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual(['node-modules-missing']);
    });

    it('fails when the project uses husky and git does not run its hooks', async () => {
      // ARRANGE
      mkdirSync(path.join(dir, '.husky'));
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual(['husky-missing']);
    });

    it('fails core.bare=true', async () => {
      // ARRANGE
      await git('config', 'core.bare', 'true');
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toContain('core-bare');
    });

    it('fails core.symlinks=false', async () => {
      // ARRANGE
      await git('config', 'core.symlinks', 'false');
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual(['core-symlinks-disabled']);
    });

    it('fails .claude/rules entries that are plain files, and accepts real links', async () => {
      // ARRANGE
      const rules = path.join(dir, '.claude', 'rules');
      mkdirSync(rules, { recursive: true });
      writeFileSync(path.join(dir, 'adr.md'), '# adr\n');
      symlinkSync(path.join(dir, 'adr.md'), path.join(rules, 'linked.md'));
      const linkedOnly = await ids();
      writeFileSync(path.join(rules, 'copied.md'), '# copy\n');
      // ACT
      const found = (await violations()).find((violation) => violation.id === 'claude-rules-not-links');
      // ASSERT
      expect(linkedOnly).toEqual([]);
      expect(found?.problem).toContain('copied.md');
      expect(found?.problem).not.toContain('linked.md');
    });
  });
});

describe('edge cases', () => {
  describe('readCheckoutFacts', () => {
    it('reads a healthy checkout without husky as healthy', async () => {
      // ARRANGE
      // ACT
      const actual = await ids();
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});
