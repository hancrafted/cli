import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { inject } from './inject.pure.ts';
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
  useCopyOf,
  useEmptyRepository,
} from './testing/case-repository.impure.ts';
import { commitAll, git, read, snapshot, write } from './testing/project-files.impure.ts';
import { recordAs, rewriteManifest } from './testing/recorded-parts.impure.ts';
import { GRADER_FILE, GRADER_REPLACE, OXLINT, SEED_FILE, SEED_OFFER } from './testing/shipped-paths.pure.ts';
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

startEachTestFromCurrent('olderBoth', 'withoutGrader');

describe('success cases', () => {
  describe('a repo made before per-skill markdown configs', () => {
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
      commitAll(cwd, 'pre-U6b');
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

  describe('a repo made before the manifest', () => {
    const legacy = (): void => {
      useCopyOf('olderBoth');
      rmSync(join(cwd, '.hancrafted'), { recursive: true });
      const config = relPath('harness.config.json');
      const without = ['integrations', 'oxlintRules', 'huskyHooks'].reduce<string | undefined>(
        (text, key) => inject({ kind: 'json', path: config, pointer: `/${key}` }, text, undefined),
        read(cwd, config),
      );
      write(cwd, config, without ?? '');
      git(cwd, 'add', '-A');
      git(cwd, '-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--quiet', '--amend', '--no-edit');
    };

    it('replaces an unedited older file, infers the setup choices and records the manifest', async () => {
      // ARRANGE
      legacy();
      const wanted = JSON.parse(read(current, 'harness.config.json')) as Record<string, unknown>;
      const lines = [
        GRADER_REPLACE,
        SEED_OFFER,
        'bootstrap: no .hancrafted/manifest.json',
        'record .hancrafted/manifest.json',
      ];
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      for (const line of lines) expect(outcome.out).toContain(line);
      expect(outcome.out).toMatch(/inferred integrations: .*archgate/);
      const config = JSON.parse(read(cwd, 'harness.config.json')) as Record<string, unknown>;
      for (const key of ['integrations', 'oxlintRules', 'huskyHooks']) expect(config[key]).toEqual(wanted[key]);
      expect(read(cwd, GRADER_FILE)).toBe(read(current, GRADER_FILE));
      const recorded = (folder: string): string[] =>
        Object.entries(parseManifest(read(folder, '.hancrafted/manifest.json'), VERSION).parts)
          .filter(([key]) => !key.startsWith('skill:') && key !== `file:${SEED_FILE}`)
          .map(([key, entry]) =>
            key.includes('#/devDependencies/') && entry.policy === 'union'
              ? `${key} union`
              : `${key} ${JSON.stringify(entry)}`,
          );
      expect(recorded(cwd)).toEqual(recorded(current));
    });

    it('leaves an integration and a hook the tree never had out of the inferred choices', async () => {
      // ARRANGE
      legacy();
      rmSync(join(cwd, '.github'), { recursive: true });
      rmSync(join(cwd, '.husky/pre-push'));
      commitAll(cwd, 'drop ci and the push hook');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.out).toMatch(/inferred integrations: .*archgate/);
      expect(outcome.out).not.toMatch(/inferred integrations: .*github-ci/);
      expect(outcome.out).toContain('inferred huskyHooks: pre-commit\n');
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      expect(config.integrations).not.toContain('github-ci');
      expect(readdirSync(cwd)).not.toContain('.github');
    });

    it('reads a union line that was in the init commit and is gone now as removed by the user', async () => {
      // ARRANGE
      legacy();
      const line = 'coverage/';
      write(cwd, '.gitignore', read(cwd, '.gitignore').replace(`${line}\n`, ''));
      commitAll(cwd, 'drop a line');
      const kept = `kept removed line:.gitignore#${line}`;
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain(kept);
      expect(read(cwd, '.gitignore').split('\n')).not.toContain(line);
    });

    it('writes nothing on the second run', async () => {
      // ARRANGE
      legacy();
      await runUpdate(cwd);
      commitAll(cwd, 'update');
      // ACT
      const second = await runUpdate(cwd);
      // ASSERT
      expect(second.code).toBe('succeeded');
      expect(second.out).toMatch(/already at 9\.9\.9/);
      expect(second.writes).toEqual([]);
    });

    it('refuses a file the user edited after init and changes nothing', async () => {
      // ARRANGE
      legacy();
      write(cwd, OXLINT, `${read(cwd, OXLINT)}\n`.replace('{', '{ "x": 1,'));
      commitAll(cwd, 'user edit');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain(`conflict edited file:${OXLINT}`);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('takes the init commit as the base, not a later one', async () => {
      // ARRANGE
      legacy();
      write(cwd, GRADER_FILE, `${read(cwd, GRADER_FILE)}export const edited = 1;\n`);
      write(cwd, 'harness.config.json', `${read(cwd, 'harness.config.json').replace('{', '{\n  "note": 1,')}`);
      commitAll(cwd, 'user edit');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain(`conflict edited file:${GRADER_FILE}`);
    });

    it('does not trust the text of a file the user added by hand after init', async () => {
      // ARRANGE
      useCopyOf('withoutGrader');
      rmSync(join(cwd, '.hancrafted'), { recursive: true });
      write(cwd, GRADER_FILE, 'export const byHand = 1;\n');
      commitAll(cwd, 'a hand fix');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain(`conflict unknown file:${GRADER_FILE}`);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('reads every differing tool file as unknown when there is no git history', async () => {
      // ARRANGE
      useCopyOf('olderBoth');
      rmSync(join(cwd, '.hancrafted'), { recursive: true });
      rmSync(join(cwd, '.git'), { recursive: true });
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain(`conflict unknown file:${GRADER_FILE}`);
      expect(outcome.out).not.toContain(GRADER_REPLACE);
    });
  });

  describe('setup choices from before the nightly split', () => {
    const beforeSplit = (): void => {
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      config.integrations = config.integrations.filter((id) => !['nightly', 'dependabot', 'eval-manual'].includes(id));
      write(cwd, 'harness.config.json', `${JSON.stringify(config, null, 2)}\n`);
      commitAll(cwd, 'saved choices from before the split');
    };

    it('adds nightly to the saved choices and keeps nightly.yml instead of retiring it', async () => {
      // ARRANGE
      beforeSplit();
      // ACT
      const outcome = await runUpdate(cwd);
      commitAll(cwd);
      const again = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('migrated integrations: added nightly');
      expect(outcome.out).not.toContain('delete file:.github/workflows/nightly.yml');
      expect(read(cwd, '.github/workflows/nightly.yml')).toBe(read(current, '.github/workflows/nightly.yml'));
      const saved = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      expect(saved.integrations).toContain('nightly');
      expect(saved.integrations.indexOf('nightly')).toBe(saved.integrations.indexOf('github-ci') + 1);
      expect(again.out).toContain('already at 9.9.9');
      expect(again.out).not.toContain('migrated');
    });

    it('does not add nightly back when the user deleted the nightly.yml the tool wrote', async () => {
      // ARRANGE
      beforeSplit();
      rmSync(join(cwd, '.github/workflows/nightly.yml'));
      commitAll(cwd, 'the user drops nightly');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).not.toContain('migrated');
      expect(readdirSync(join(cwd, '.github/workflows'))).not.toContain('nightly.yml');
      const saved = JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] };
      expect(saved.integrations).not.toContain('nightly');
    });

    it('does not add nightly when the tree never held a nightly.yml the tool wrote', async () => {
      // ARRANGE
      beforeSplit();
      rmSync(join(cwd, '.github/workflows/nightly.yml'));
      rewriteManifest(cwd, (parts) => {
        delete parts['file:.github/workflows/nightly.yml'];
      });
      commitAll(cwd, 'no nightly workflow');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.out).not.toContain('migrated');
      expect((JSON.parse(read(cwd, 'harness.config.json')) as { integrations: string[] }).integrations).not.toContain(
        'nightly',
      );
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
