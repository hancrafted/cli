import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { partKey, relPath } from './locator.pure.ts';
import { parseManifest } from './manifest.pure.ts';
import type { Locator } from './part.types.ts';
import { describe, expect, it } from 'vitest';
import {
  counter,
  current,
  cwd,
  root,
  startEachTestFromCurrent,
  useEmptyRepository,
} from './testing/case-repository.impure.ts';
import { commitAll, read, snapshot, write } from './testing/project-files.impure.ts';
import { recordAs } from './testing/recorded-parts.impure.ts';
import { drive, runUpdate, VERSION } from './testing/update-run.impure.ts';

function stubGitFailingLsFiles(): string {
  const real = spawnSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).stdout.trim();
  const bin = join(root, `git-stub-${counter}`);
  mkdirSync(bin, { recursive: true });
  const script = `#!/bin/sh\nif [ "$1" = ls-files ]; then echo 'fatal: index file corrupt' >&2; exit 128; fi\nexec '${real}' "$@"\n`;
  writeFileSync(join(bin, 'git'), script);
  chmodSync(join(bin, 'git'), 0o755);
  return bin;
}

startEachTestFromCurrent();

describe('success cases', () => {
  describe('a repo without the markdown config of its example skill', () => {
    const SKILL_CONFIG_FILE = 'skills/example/markdown-harness.config.yaml';
    const SKILL_CONFIG_LOCATOR: Locator = { kind: 'file', path: relPath(SKILL_CONFIG_FILE) };

    it('does not record the per-skill config in the manifest init writes', () => {
      // ARRANGE
      const manifest = parseManifest(read(current, '.hancrafted/manifest.json'), VERSION);
      // ACT
      const recorded = Object.keys(manifest.parts);
      // ASSERT
      expect(recorded).not.toContain(partKey(SKILL_CONFIG_LOCATOR));
    });

    it('does not create the config next to the old SKILL.md, and check:docs stays green', async () => {
      // ARRANGE
      rmSync(join(cwd, SKILL_CONFIG_FILE));
      recordAs(cwd, SKILL_CONFIG_LOCATOR, undefined);
      commitAll(cwd, 'no config for the example skill');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.writes.filter((path) => path.endsWith('markdown-harness.config.yaml'))).toEqual([]);
      expect(readdirSync(join(cwd, 'skills/example'))).toEqual(['SKILL.md']);
    });

    it('leaves no orphan config in a renamed example folder', async () => {
      // ARRANGE
      rmSync(join(cwd, 'skills/example'), { recursive: true });
      recordAs(cwd, SKILL_CONFIG_LOCATOR, undefined);
      commitAll(cwd, 'example removed');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.writes.filter((path) => path.endsWith('markdown-harness.config.yaml'))).toEqual([]);
      expect(readdirSync(join(cwd, 'skills')).includes('example')).toBe(false);
    });
  });
});

describe('failure cases', () => {
  describe('a repo update cannot read', () => {
    it('exits 2 when harness.config.json is missing and points to init', async () => {
      // ARRANGE
      rmSync(join(cwd, 'harness.config.json'));
      const pointer = /hancrafted init/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toMatch(pointer);
    });

    it('exits 2 when the manifest was written by a newer hancrafted', async () => {
      // ARRANGE
      const manifest = read(cwd, '.hancrafted/manifest.json').replace('"writer": "9.9.9"', '"writer": "99.0.0"');
      write(cwd, '.hancrafted/manifest.json', manifest);
      const message = /last updated by hancrafted 99\.0\.0/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toMatch(message);
    });
  });

  describe('a project without a manifest', () => {
    it.each([[[]], [['--check']], [['--force']]])(
      'exits 2 under %j, points to --adopt and changes nothing, although git holds what init wrote',
      async (argv) => {
        // ARRANGE
        rmSync(join(cwd, '.hancrafted'), { recursive: true });
        commitAll(cwd, 'the manifest deleted');
        const before = snapshot(cwd);
        const pointer = /\.hancrafted\/manifest\.json is missing.*hancrafted update --adopt/;
        // ACT
        const outcome = await runUpdate(cwd, argv);
        // ASSERT
        expect(outcome.code).toBe(2);
        expect(outcome.err).toMatch(pointer);
        expect(outcome.foreign).toEqual([]);
        expect(snapshot(cwd)).toEqual(before);
      },
    );
  });

  describe('a skills-lock.json of another version', () => {
    const olderLock = (): void => {
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as object;
      write(cwd, 'skills-lock.json', `${JSON.stringify({ ...lock, version: 1 }, null, 2)}\n`);
      commitAll(cwd, 'a version 1 lock');
    };

    it.each([[[]], [['--check']], [['--force']], [['--keep=skills-lock.json']]])(
      'exits 2 under %j, names the installer and changes nothing',
      async (argv) => {
        // ARRANGE
        olderLock();
        const before = snapshot(cwd);
        const pointer = /skills-lock\.json is not version 2.*skills@1\.9\.1 experimental_install/;
        // ACT
        const outcome = await runUpdate(cwd, argv);
        // ASSERT
        expect(outcome.code).toBe(2);
        expect(outcome.err).toMatch(pointer);
        expect(outcome.foreign).toEqual([]);
        expect(snapshot(cwd)).toEqual(before);
      },
    );
  });

  describe('a git index update cannot read', () => {
    it('exits 3 and writes nothing when git ls-files fails in the working tree', async () => {
      // ARRANGE
      const firstOnPath = stubGitFailingLsFiles();
      const before = snapshot(cwd);
      const named = 'git ls-files';
      // ACT
      const outcome = await runUpdate(cwd, ['--force'], { firstOnPath });
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(outcome.err).toContain(named);
      expect(outcome.writes).toEqual([]);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('a manifest written by a newer hancrafted', () => {
    const newerManifest = (): void => {
      const manifest = read(cwd, '.hancrafted/manifest.json').replace('"writer": "9.9.9"', '"writer": "99.0.0"');
      write(cwd, '.hancrafted/manifest.json', manifest);
    };

    it('is named before an integration in harness.config.json this binary does not know', async () => {
      // ARRANGE
      newerManifest();
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      write(
        cwd,
        'harness.config.json',
        `${JSON.stringify({ ...config, integrations: [...config.integrations, 'from-the-future'] }, null, 2)}\n`,
      );
      const message = /last updated by hancrafted 99\.0\.0/;
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toMatch(message);
    });

    it('is named before a missing harness.config.json', async () => {
      // ARRANGE
      newerManifest();
      rmSync(join(cwd, 'harness.config.json'));
      const message = /last updated by hancrafted 99\.0\.0/;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(2);
      expect(outcome.err).toMatch(message);
    });
  });
});

describe('edge cases', () => {
  describe('a skills-lock.json of another version in a project without the skills', () => {
    it('is not read, so the update goes on', async () => {
      // ARRANGE
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      const integrations = config.integrations.filter((id) => id !== 'skills');
      write(cwd, 'harness.config.json', `${JSON.stringify({ ...config, integrations }, null, 2)}\n`);
      commitAll(cwd, 'the project drops the skills');
      await runUpdate(cwd);
      write(cwd, 'skills-lock.json', '{ "version": 1, "skills": {} }\n');
      commitAll(cwd, 'a lock of its own');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.err).toBe('');
    });
  });

  describe('init where git cannot read the index', () => {
    it('exits 3 and writes nothing', async () => {
      // ARRANGE
      useEmptyRepository();
      const firstOnPath = stubGitFailingLsFiles();
      const named = 'git ls-files';
      // ACT
      const outcome = await drive({ command: 'init', cwd, argv: ['--yes'] }, { firstOnPath });
      // ASSERT
      expect(outcome.code).toBe(3);
      expect(outcome.err).toContain(named);
      expect(snapshot(cwd)).toEqual({});
    });
  });
});
