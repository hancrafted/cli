import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { partKey, relPath } from './locator.pure.ts';
import { parseManifest } from './manifest.pure.ts';
import type { Locator } from './part.types.ts';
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
      expect(outcome.code).toBe('succeeded');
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
      expect(outcome.code).toBe('invalidCall');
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
      expect(outcome.code).toBe('invalidCall');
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
        expect(outcome.code).toBe('invalidCall');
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
      expect(outcome.code).toBe('environmentFailed');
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
      expect(outcome.code).toBe('invalidCall');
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
      expect(outcome.code).toBe('invalidCall');
      expect(outcome.err).toMatch(message);
    });
  });

  describe('no git on PATH', () => {
    it.each<['init' | 'update', string[]]>([
      ['update', []],
      ['update', ['--check']],
      ['init', ['--check']],
    ])('ends %s %j as environmentFailed and names git, not baseBranch', async (command, argv) => {
      // ARRANGE
      const behaviour = { gitMissing: true } as const;
      // ACT
      const outcome = await drive({ command, cwd, argv }, behaviour);
      // ASSERT
      expect(outcome.code).toBe('environmentFailed');
      expect(outcome.err).toMatch(/git could not be started \(.*ENOENT.*\)\. Install git/);
      expect(outcome.err).not.toContain('baseBranch');
    });
  });

  describe('a file of hancrafted that cannot be read', () => {
    it.each<['init' | 'update', string, string[]]>([
      ['update', 'harness.config.json', []],
      ['update', 'harness.config.json', ['--check']],
      ['init', 'harness.config.json', ['--check']],
      ['update', '.hancrafted/manifest.json', ['--check']],
    ])('ends %s with a folder at %s as invalidCall under %j', async (command, path, argv) => {
      // ARRANGE
      rmSync(join(cwd, path));
      mkdirSync(join(cwd, path));
      // ACT
      const outcome = await drive({ command, cwd, argv }, {});
      // ASSERT
      expect(outcome.code).toBe('invalidCall');
      expect(outcome.err).toMatch(new RegExp(`${path}.*EISDIR`));
      expect(outcome.writes).toEqual([]);
    });
  });
});

describe('edge cases', () => {
  describe('init where git cannot read the index', () => {
    it('exits 3 and writes nothing', async () => {
      // ARRANGE
      useEmptyRepository();
      const firstOnPath = stubGitFailingLsFiles();
      const named = 'git ls-files';
      // ACT
      const outcome = await drive({ command: 'init', cwd, argv: ['--yes'] }, { firstOnPath });
      // ASSERT
      expect(outcome.code).toBe('environmentFailed');
      expect(outcome.err).toContain(named);
      expect(snapshot(cwd)).toEqual({});
    });
  });
});
