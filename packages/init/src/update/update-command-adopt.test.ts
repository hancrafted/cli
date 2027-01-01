import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { current, cwd, startEachTestFromCurrent, status, useCopyOf } from './testing/case-repository.impure.ts';
import { npmInstalls } from './testing/foreign-installs.pure.ts';
import { BY_HAND, handWritten, IGNORED, SEED_BY_HAND } from './testing/hand-written.impure.ts';
import { OLDER_BOTH } from './testing/older-binaries.impure.ts';
import { commitAll, git, read, snapshot, write } from './testing/project-files.impure.ts';
import { editPackage, manifestOf, recordIn, rewriteManifest } from './testing/recorded-parts.impure.ts';
import { GRADER_FILE, GRADER_REPLACE, OXLINT, SEED_FILE } from './testing/shipped-paths.pure.ts';
import { NEXT, runUpdate } from './testing/update-run.impure.ts';

const allMatch = (): void => {
  useCopyOf('current');
  rmSync(join(cwd, '.hancrafted'), { recursive: true });
  git(cwd, 'add', '-A');
  git(cwd, '-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '--quiet', '--amend', '--no-edit');
};

const UNION_DEV = 'husky';

const UNION_DEV_KEY = `json:package.json#/devDependencies/${UNION_DEV}`;

function toolScript(): string {
  const prefix = 'json:package.json#/scripts/';
  const tool = Object.entries(manifestOf(current).parts).find(
    ([name, recorded]) => name.startsWith(prefix) && recorded.policy === 'tool',
  );
  return (tool?.[0] ?? prefix).slice(prefix.length);
}

startEachTestFromCurrent();

describe('success cases', () => {
  describe('--adopt, a bare run', () => {
    it('reports every part as match, differs or missing, and records nothing', async () => {
      // ARRANGE
      handWritten();
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toMatch(/^match file:/m);
      expect(outcome.out).toContain(
        `differs file:${GRADER_FILE}; answer with --keep=${GRADER_FILE} or --force=${GRADER_FILE}`,
      );
      expect(outcome.out).toContain(`differs file:${SEED_FILE}; a seed, left as yours and not recorded`);
      expect(outcome.out).toContain(`missing file:${OXLINT}; created, unless --keep=${OXLINT} holds its file`);
      expect(outcome.out).toContain(`missing line:.gitignore#${IGNORED}; created`);
      expect(outcome.out).toContain('-export const byHand = 1;');
      expect(outcome.out).toMatch(/adopt: \d+ match, 2 differs, 2 missing; 1 to answer/);
      expect(outcome.err).toContain('nothing was recorded');
      expect(snapshot(cwd)).toEqual(before);
      expect(outcome.writes).toEqual([]);
      expect(outcome.foreign).toEqual([]);
    });
  });

  describe('--adopt, a bare run on a tree that matches what the binary writes', () => {
    it('reports nothing to answer, records nothing, and names the run that records', async () => {
      // ARRANGE
      allMatch();
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toMatch(/adopt: \d+ match, 0 differs, 0 missing; 0 to answer/);
      expect(outcome.out).not.toMatch(/^(differs|missing) /m);
      expect(outcome.err).toContain('no part needs an answer');
      expect(outcome.err).toContain('update --adopt --force');
      expect(snapshot(cwd)).toEqual(before);
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('--adopt with nothing to answer', () => {
    it('records the manifest from a named --force that takes no part, so the report is what tells it apart', async () => {
      // ARRANGE
      handWritten();
      write(cwd, GRADER_FILE, read(current, GRADER_FILE));
      commitAll(cwd, 'the grader back to the shipped text');
      const report = await runUpdate(cwd, ['--adopt']);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt', '--force=.none']);
      // ASSERT
      expect(report.out).toMatch(/; 0 to answer$/m);
      expect(outcome.code).toBe('succeeded');
      expect(outcome.writes).toContain(join(cwd, '.hancrafted/manifest.json'));
      expect(read(cwd, SEED_FILE)).toBe(SEED_BY_HAND);
      expect(read(cwd, OXLINT)).toBe(read(current, OXLINT));
    });
  });

  describe('--adopt, a dev dependency at the range the user chose', () => {
    it("records it, so a later removal reads as the user's and is not installed again", async () => {
      // ARRANGE
      handWritten();
      editPackage(cwd, (manifest) => {
        manifest.devDependencies[UNION_DEV] = '^1.2.3';
      });
      commitAll(cwd, "a range of the user's own");
      await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      commitAll(cwd, 'adopt');
      const recorded = recordIn(cwd, UNION_DEV_KEY);
      editPackage(cwd, (manifest) => {
        delete manifest.devDependencies[UNION_DEV];
      });
      commitAll(cwd, 'the user removes it');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(recorded).toMatchObject({ policy: 'union' });
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain(`kept removed ${UNION_DEV_KEY}`);
      expect(npmInstalls(outcome)).toEqual([]);
    });

    it('records it on the next plain update when an earlier adopt left it out', async () => {
      // ARRANGE
      handWritten();
      editPackage(cwd, (manifest) => {
        manifest.devDependencies[UNION_DEV] = '^1.2.3';
      });
      commitAll(cwd, "a range of the user's own");
      await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      rewriteManifest(cwd, (parts) => {
        delete parts[UNION_DEV_KEY];
      });
      commitAll(cwd, 'an adopt from before the fix');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('record .hancrafted/manifest.json');
      expect(recordIn(cwd, UNION_DEV_KEY)).toMatchObject({ policy: 'union' });
      expect(read(cwd, 'package.json')).toContain('"^1.2.3"');
    });
  });

  describe('--adopt, a missing tool part under a path --keep names', () => {
    it('says so in the report, and the recording run keeps it out and records it as kept', async () => {
      // ARRANGE
      handWritten();
      const script = toolScript();
      const pkg = JSON.parse(read(cwd, 'package.json')) as { scripts: Record<string, string> };
      delete pkg.scripts[script];
      write(cwd, 'package.json', `${JSON.stringify(pkg, null, 2)}\n`);
      commitAll(cwd, 'drop a script');
      const key = `json:package.json#/scripts/${script}`;
      // ACT
      const report = await runUpdate(cwd, ['--adopt']);
      const outcome = await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE},package.json`]);
      // ASSERT
      expect(report.out).toContain(`missing ${key}; created, unless --keep=package.json holds its file`);
      expect(outcome.code).toBe('succeeded');
      expect(JSON.parse(read(cwd, 'package.json')).scripts[script]).toBeUndefined();
      expect(recordIn(cwd, key)).toEqual({ policy: 'kept' });
    });
  });

  describe('--adopt, a hand-written skill folder', () => {
    it('says in the report the folder conflict the write run refuses', async () => {
      // ARRANGE
      handWritten();
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, unknown> };
      const name = Object.keys(lock.skills)[0] ?? '';
      rmSync(join(cwd, 'skills-lock.json'));
      write(cwd, `.agents/skills/${name}/SKILL.md`, '# my own skill\n');
      commitAll(cwd, 'a hand-written skill');
      // ACT
      const report = await runUpdate(cwd, ['--adopt']);
      const refused = await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      // ASSERT
      const folder = /^conflict edited folder:(\S+)$/m.exec(refused.out)?.[1] ?? '';
      expect(refused.code).toBe('answeredNo');
      expect(folder).not.toBe('');
      expect(report.out).toContain(`skill:${name}; conflict edited folder:${folder}; answer with --force=${folder}`);
    });
  });

  describe('--adopt with --keep', () => {
    it('keeps the hand-written file, creates what is missing, records the manifest and converges', async () => {
      // ARRANGE
      handWritten();
      // ACT
      const first = await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      commitAll(cwd, 'adopt');
      const check = await runUpdate(cwd, ['--check']);
      const second = await runUpdate(cwd);
      // ASSERT
      expect(first.code).toBe('succeeded');
      expect(read(cwd, GRADER_FILE)).toBe(BY_HAND);
      expect(read(cwd, SEED_FILE)).toBe(SEED_BY_HAND);
      expect(read(cwd, OXLINT)).toBe(read(current, OXLINT));
      expect(read(cwd, '.gitignore').split('\n')).toContain(IGNORED);
      const parts: Record<string, unknown> = manifestOf(cwd).parts;
      expect(parts[`file:${GRADER_FILE}`]).toEqual({ policy: 'kept' });
      expect(parts[`file:${OXLINT}`]).toMatchObject({ policy: 'tool' });
      expect(parts[`file:${SEED_FILE}`]).toBeUndefined();
      expect(check.code).toBe('succeeded');
      expect(check.out).toContain('update: already at 9.9.9');
      expect(second.code).toBe('succeeded');
      expect(second.writes).toEqual([]);
    });
  });

  describe('--adopt with --force', () => {
    it('takes the shipped text of every differing tool file, never a seed, and converges', async () => {
      // ARRANGE
      handWritten();
      // ACT
      const first = await runUpdate(cwd, ['--adopt', '--force']);
      commitAll(cwd, 'adopt');
      const check = await runUpdate(cwd, ['--check']);
      const second = await runUpdate(cwd);
      // ASSERT
      expect(first.code).toBe('succeeded');
      expect(read(cwd, GRADER_FILE)).toBe(read(current, GRADER_FILE));
      expect(read(cwd, SEED_FILE)).toBe(SEED_BY_HAND);
      const parts: Record<string, unknown> = manifestOf(cwd).parts;
      expect(parts[`file:${GRADER_FILE}`]).toMatchObject({ policy: 'tool' });
      expect(check.code).toBe('succeeded');
      expect(second.writes).toEqual([]);
    });
  });

  describe('the update after an adopt', () => {
    it('reads a union line the user removes as kept removed, from the manifest and not from git', async () => {
      // ARRANGE
      handWritten();
      await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      commitAll(cwd, 'adopt');
      write(cwd, '.gitignore', read(cwd, '.gitignore').replace(`${IGNORED}\n`, ''));
      commitAll(cwd, 'drop a line');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain(`kept removed line:.gitignore#${IGNORED}`);
    });

    it('replaces an older tool file the adopt recorded, as any update does', async () => {
      // ARRANGE
      handWritten();
      await runUpdate(cwd, ['--adopt', '--force'], { assets: OLDER_BOTH });
      commitAll(cwd, 'adopt');
      // ACT
      const outcome = await runUpdate(cwd, [], { version: NEXT });
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain(GRADER_REPLACE);
      expect(read(cwd, GRADER_FILE)).toBe(read(current, GRADER_FILE));
    });
  });
});

describe('failure cases', () => {
  describe('--adopt, a harness.config.json without the setup choices', () => {
    it('reads the integrations and the hooks from the tree, and names what it read', async () => {
      // ARRANGE
      handWritten();
      const config = JSON.parse(read(cwd, 'harness.config.json')) as Record<string, unknown>;
      for (const key of ['integrations', 'oxlintRules', 'huskyHooks']) delete config[key];
      write(cwd, 'harness.config.json', `${JSON.stringify(config, null, 2)}\n`);
      rmSync(join(cwd, '.github'), { recursive: true });
      rmSync(join(cwd, '.husky/pre-push'));
      commitAll(cwd, 'no choices, no CI and no push hook');
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toMatch(/inferred integrations: .*archgate/);
      expect(outcome.out).not.toMatch(/inferred integrations: .*github-ci/);
      expect(outcome.out).toContain('inferred huskyHooks: pre-commit\n');
    });
  });

  describe('--adopt, a differing tool file nothing takes', () => {
    it('refuses a differing tool file it does not name, and changes nothing', async () => {
      // ARRANGE
      handWritten();
      write(cwd, OXLINT, '{}\n');
      commitAll(cwd, 'a second hand-written file');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain(`conflict unknown file:${OXLINT}`);
      expect(snapshot(cwd)).toEqual(before);
      expect(outcome.writes).toEqual([]);
    });

    it('refuses a differing tool file the named --force does not take', async () => {
      // ARRANGE
      handWritten();
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt', `--force=${OXLINT}`]);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain(`conflict unknown file:${GRADER_FILE}`);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('--adopt, a write run a signal stops', () => {
    it('puts the tree back with no manifest, and the rerun records it', async () => {
      // ARRANGE
      handWritten();
      const before = snapshot(cwd);
      const stopOnFirstWrite = (_path: string, fire: (signal: 'SIGINT') => void): void => fire('SIGINT');
      // ACT
      const stopped = await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`], { onWrite: stopOnFirstWrite });
      const restored = snapshot(cwd);
      const left = status();
      const rerun = await runUpdate(cwd, ['--adopt', `--keep=${GRADER_FILE}`]);
      // ASSERT
      expect(stopped.code).toBe('interrupted');
      expect(restored).toEqual(before);
      expect(left).toBe('');
      expect(rerun.code).toBe('succeeded');
      expect(recordIn(cwd, `file:${GRADER_FILE}`)).toEqual({ policy: 'kept' });
    });
  });

  describe('--adopt, a write run on a dirty tree', () => {
    it('refuses to write on a dirty tree', async () => {
      // ARRANGE
      handWritten();
      write(cwd, 'scratch.txt', 'uncommitted\n');
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt', '--force']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.err).toMatch(/uncommitted changes/);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('a refused --adopt', () => {
    it('exits 2 when the repo already has a manifest, and points to update', async () => {
      // ARRANGE
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt', '--force']);
      // ASSERT
      expect(outcome.code).toBe('invalidCall');
      expect(outcome.err).toContain('already has');
      expect(snapshot(cwd)).toEqual(before);
    });

    it('exits 2 beside --check, a usage error', async () => {
      // ARRANGE
      const argv = ['--adopt', '--check'];
      // ACT
      const outcome = await runUpdate(cwd, argv);
      // ASSERT
      expect(outcome.code).toBe('invalidCall');
      expect(outcome.err).toContain('usage: hancrafted update');
    });

    it('exits 2 in a folder with no harness.config.json', async () => {
      // ARRANGE
      rmSync(join(cwd, 'harness.config.json'));
      rmSync(join(cwd, '.hancrafted'), { recursive: true });
      commitAll(cwd, 'no config');
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt']);
      // ASSERT
      expect(outcome.code).toBe('invalidCall');
      expect(outcome.err).toContain('harness.config.json is missing');
    });
  });
});

describe('edge cases', () => {
  describe('--adopt, a bare run on unusual trees', () => {
    it('runs on a dirty tree, as --check does', async () => {
      // ARRANGE
      handWritten();
      write(cwd, 'scratch.txt', 'uncommitted\n');
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain(`differs file:${GRADER_FILE}`);
      expect(outcome.err).not.toMatch(/uncommitted changes/);
    });

    it('never reads the hand-written first commit as shipped text', async () => {
      // ARRANGE
      handWritten();
      // ACT
      const outcome = await runUpdate(cwd, ['--adopt']);
      // ASSERT
      expect(outcome.out).not.toContain(`replace file:${GRADER_FILE}`);
      expect(read(cwd, GRADER_FILE)).toBe(BY_HAND);
    });
  });
});
