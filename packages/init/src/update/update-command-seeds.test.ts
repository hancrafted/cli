import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { canonical } from './canonical.pure.ts';
import { relPath } from './locator.pure.ts';
import { current, cwd, startEachTestFromCurrent, useCopyOf } from './testing/case-repository.impure.ts';
import { commitAll, read, snapshot, write } from './testing/project-files.impure.ts';
import { digestOf, recordAs, rewriteManifest } from './testing/recorded-parts.impure.ts';
import { OLDER_SEED_LINE, SEED_FILE, SEED_OFFER } from './testing/shipped-paths.pure.ts';
import { runUpdate } from './testing/update-run.impure.ts';

const SUITE = 'evals/skills/example';

const SUITE_TEST = `${SUITE}/graders/code/echoes-the-message/grade.test.ts`;

const NEW_SUITE_FILES = [
  `${SUITE}/cases/example/proof/proof.json`,
  `${SUITE}/cases/example/proof/EX01.good.md`,
  `${SUITE}/cases/example/proof/EX01.bad.md`,
  `${SUITE}/graders/code/echoes-the-message/examples/says-the-message.md`,
  `${SUITE}/graders/code/echoes-the-message/examples/says-something-else.md`,
  `${SUITE}/graders/code/echoes-the-message/examples/says-the-message-in-capitals.md`,
];

const createdSuiteLines = (out: string): string[] =>
  out.split('\n').filter((line) => line.startsWith(`create file:${SUITE}/`) || line.startsWith('create file:skills/'));

function seedOlderSuite(cwd: string, test = `${read(cwd, SUITE_TEST)}export const older = 1;\n`): void {
  for (const path of NEW_SUITE_FILES) rmSync(join(cwd, path));
  write(cwd, SUITE_TEST, test);
  rewriteManifest(cwd, (parts) => {
    for (const path of NEW_SUITE_FILES) delete parts[`file:${path}`];
    parts[`file:${SUITE_TEST}`] = {
      policy: 'seed',
      digest: digestOf(canonical({ kind: 'file', path: relPath(SUITE_TEST) }, test)),
    };
  });
  commitAll(cwd, 'the example suite an older binary seeded');
}

startEachTestFromCurrent('olderSeed', 'olderLock');

describe('success cases', () => {
  describe('seeds', () => {
    it('shows an unedited seed with a changed template as an offer with its diff, and exits 0 on update and --check', async () => {
      // ARRANGE
      useCopyOf('olderSeed');
      const before = snapshot(cwd);
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const updated = await runUpdate(cwd);
      // ASSERT
      expect(checked.code).toBe('succeeded');
      expect(checked.out).toContain(SEED_OFFER);
      expect(updated.code).toBe('succeeded');
      expect(updated.out).toContain(OLDER_SEED_LINE);
      expect(updated.writes).toEqual([]);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('writes the offered seed only under --force', async () => {
      // ARRANGE
      useCopyOf('olderSeed');
      const shipped = read(current, SEED_FILE);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(read(cwd, SEED_FILE)).toBe(shipped);
    });

    it('creates a seed that is missing and was never recorded', async () => {
      // ARRANGE
      rmSync(join(cwd, '.nvmrc'));
      recordAs(cwd, { kind: 'file', path: relPath('.nvmrc') }, undefined);
      commitAll(cwd);
      const shipped = '24\n';
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(read(cwd, '.nvmrc')).toBe(shipped);
    });
  });

  describe('an example eval suite an older binary seeded', () => {
    it('offers the changed grader test and creates none of the suite files the older binary did not seed', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const before = snapshot(cwd);
      const none: string[] = [];
      const upgrade = `Run hancrafted update --force=${SUITE_TEST} to upgrade the suite.`;
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const updated = await runUpdate(cwd);
      // ASSERT
      expect(checked.code).toBe('succeeded');
      expect(checked.out).toContain(`offer file:${SUITE_TEST}`);
      expect(checked.out).toContain(upgrade);
      expect(createdSuiteLines(checked.out)).toEqual(none);
      expect(updated.code).toBe('succeeded');
      expect(snapshot(cwd)).toEqual(before);
    });

    it('upgrades the whole suite to what this binary seeds under --force, then --check finds nothing', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const shipped = Object.fromEntries([SUITE_TEST, ...NEW_SUITE_FILES].map((path) => [path, read(current, path)]));
      // ACT
      const forced = await runUpdate(cwd, ['--force']);
      commitAll(cwd);
      const again = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(forced.code).toBe('succeeded');
      expect(Object.fromEntries(Object.keys(shipped).map((path) => [path, read(cwd, path)]))).toEqual(shipped);
      expect(again.code).toBe('succeeded');
      expect(again.writes).toEqual([]);
    });

    it('upgrades the suite when --force names the offered grader test', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const shipped = NEW_SUITE_FILES.map((path) => read(current, path));
      // ACT
      const forced = await runUpdate(cwd, [`--force=${SUITE_TEST}`]);
      // ASSERT
      expect(forced.code).toBe('succeeded');
      expect(NEW_SUITE_FILES.map((path) => read(cwd, path))).toEqual(shipped);
    });

    it('upgrades the suite under --force when only the example skill markdown was edited', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const skill = 'skills/example/SKILL.md';
      const edited = `${read(cwd, skill)}Mine.\n`;
      write(cwd, skill, edited);
      commitAll(cwd, 'the adopter edits the example skill');
      const shipped = [SUITE_TEST, ...NEW_SUITE_FILES].map((path) => read(current, path));
      // ACT
      const forced = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(forced.code).toBe('succeeded');
      expect(read(cwd, skill)).toBe(edited);
      expect([SUITE_TEST, ...NEW_SUITE_FILES].map((path) => read(cwd, path))).toEqual(shipped);
    });
  });

  describe('a seeded skills-lock.json whose curated entry the user edited', () => {
    const editEntry = (): void => {
      useCopyOf('olderLock');
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, { ref: string }> };
      lock.skills['ask-matt'].ref = 'mine';
      write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
      commitAll(cwd);
    };

    it('refuses the edited entry as conflict edited and offers the changed seed, writing nothing', async () => {
      // ARRANGE
      editEntry();
      const before = snapshot(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain('conflict edited skill:ask-matt');
      expect(outcome.out).toContain('offer file:skills-lock.json');
      expect(outcome.out).toContain('    -  "older": true,');
      expect(snapshot(cwd)).toEqual(before);
    });

    it('keeps the edited entry under --keep=skills-lock.json and only offers the seed', async () => {
      // ARRANGE
      editEntry();
      // ACT
      const outcome = await runUpdate(cwd, ['--keep=skills-lock.json']);
      // ASSERT
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as {
        older?: boolean;
        skills: Record<string, { ref: string }>;
      };
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('offer file:skills-lock.json');
      expect(outcome.out).toContain('    -  "older": true,');
      expect(outcome.out).toMatch(/^ {7}"skills": \{$/m);
      expect(outcome.out).not.toContain('"ref": "mine"');
      expect(lock.skills['ask-matt'].ref).toBe('mine');
      expect(lock.older).toBe(true);
    });

    it('keeps the edited entry when --force takes the seed and --keep holds the entries', async () => {
      // ARRANGE
      editEntry();
      // ACT
      const outcome = await runUpdate(cwd, ['--keep=skills-lock.json', '--force']);
      // ASSERT
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as {
        older?: boolean;
        skills: Record<string, { ref: string }>;
      };
      expect(outcome.code).toBe('succeeded');
      expect(lock.older).toBeUndefined();
      expect(lock.skills['ask-matt'].ref).toBe('mine');
    });

    it('keeps a deleted entry out when --force takes the seed and --keep holds the entries', async () => {
      // ARRANGE
      useCopyOf('olderLock');
      const before = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, unknown> };
      delete before.skills['ask-matt'];
      write(cwd, 'skills-lock.json', `${JSON.stringify(before, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--keep=skills-lock.json', '--force']);
      // ASSERT
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { older?: boolean; skills: Record<string, unknown> };
      expect(outcome.code).toBe('succeeded');
      expect(lock.older).toBeUndefined();
      expect(Object.keys(lock.skills)).not.toContain('ask-matt');
    });

    it('puts the shipped entry back under --force and reinstalls the skills', async () => {
      // ARRANGE
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, { ref: string }> };
      const shipped = lock.skills['ask-matt'].ref;
      lock.skills['ask-matt'].ref = 'mine';
      write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      const after = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, { ref: string }> };
      expect(outcome.code).toBe('succeeded');
      expect(after.skills['ask-matt'].ref).toBe(shipped);
      expect(outcome.foreign.some(({ args }) => args.includes('experimental_install'))).toBe(true);
    });

    it('refuses a curated entry the user deleted as conflict deleted, and --force brings it back', async () => {
      // ARRANGE
      const removed = 'ask-matt';
      const before = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, unknown> };
      delete before.skills[removed];
      write(cwd, 'skills-lock.json', `${JSON.stringify(before, null, 2)}\n`);
      commitAll(cwd);
      // ACT
      const refused = await runUpdate(cwd);
      const forced = await runUpdate(cwd, ['--force']);
      // ASSERT
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { older?: boolean; skills: Record<string, unknown> };
      expect(refused.code).toBe('answeredNo');
      expect(refused.out).toContain('conflict deleted skill:ask-matt');
      expect(forced.code).toBe('succeeded');
      expect(Object.keys(lock.skills)).toContain(removed);
    });
  });
});

describe('failure cases', () => {
  describe('a seed the user edited', () => {
    it('is never written, not even under --force', async () => {
      // ARRANGE
      useCopyOf('olderSeed');
      const edited = `${read(cwd, SEED_FILE)}declare const mine: 2;\n`;
      write(cwd, SEED_FILE, edited);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(read(cwd, SEED_FILE)).toBe(edited);
      expect(outcome.writes).toEqual([]);
    });
  });

  describe('an incomplete example suite upgrade', () => {
    it('keeps both offers when only one of two replacements is requested', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const config = `${SUITE}/promptfooconfig.yaml`;
      const oldConfig = 'description: older example\n';
      write(cwd, config, oldConfig);
      rewriteManifest(cwd, (parts) => {
        parts[`file:${config}`] = {
          policy: 'seed',
          digest: digestOf(canonical({ kind: 'file', path: relPath(config) }, oldConfig)),
        };
      });
      commitAll(cwd, 'the older suite also has an older promptfoo config');
      const before = snapshot(cwd);

      // ACT
      const partial = await runUpdate(cwd, [`--force=${SUITE_TEST}`]);

      // ASSERT
      expect(partial.code).toBe('succeeded');
      expect(partial.out).toContain(`offer file:${SUITE_TEST}`);
      expect(partial.out).toContain(`offer file:${config}`);
      expect(snapshot(cwd)).toEqual(before);
    });

    it('does not add examples to an existing unrecorded grader test', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      rewriteManifest(cwd, (parts) => {
        for (const key of Object.keys(parts)) if (key.startsWith(`file:${SUITE}/`)) delete parts[key];
      });
      commitAll(cwd, 'the example suite predates its records');
      const previous = read(cwd, SUITE_TEST);
      const missing: string[] = [];

      // ACT
      const forced = await runUpdate(cwd, ['--force']);
      const after = snapshot(cwd);

      // ASSERT
      expect(forced.code).toBe('succeeded');
      expect(read(cwd, SUITE_TEST)).toBe(previous);
      expect(NEW_SUITE_FILES.filter((file) => Object.hasOwn(after, file))).toEqual(missing);
    });
  });

  describe('an older example eval suite the user deleted', () => {
    it('is not recreated, not even under --force, and a second --check finds nothing', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      rmSync(join(cwd, 'skills/example'), { recursive: true });
      rmSync(join(cwd, SUITE), { recursive: true });
      commitAll(cwd, 'the adopter deletes the example');
      const none: string[] = [];
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      const forced = await runUpdate(cwd, ['--force']);
      const again = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(createdSuiteLines(checked.out)).toEqual(none);
      expect(checked.code).toBe('succeeded');
      expect(forced.code).toBe('succeeded');
      expect(readdirSync(join(cwd, 'evals/skills'))).toEqual(none);
      expect(readdirSync(join(cwd, 'skills'))).toEqual(none);
      expect(again.code).toBe('succeeded');
    });
  });

  describe('an older example eval suite whose grader test the user edited', () => {
    it('keeps the edit and seeds no half of the newer suite, not even under --force', async () => {
      // ARRANGE
      const edited = 'export const mine = 2;\n';
      seedOlderSuite(cwd);
      write(cwd, SUITE_TEST, edited);
      commitAll(cwd, 'the adopter edits the grader test');
      const before = snapshot(cwd);
      // ACT
      const forced = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(forced.code).toBe('succeeded');
      expect(read(cwd, SUITE_TEST)).toBe(edited);
      expect(snapshot(cwd)).toEqual(before);
      expect(forced.out).toContain('Update the suite manually.');
    });
  });

  describe('an older example eval suite whose case the user edited', () => {
    it('replaces no grader test whose examples it holds back, not even under --force', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const olderTest = read(cwd, SUITE_TEST);
      const casePath = `${SUITE}/cases/example/example.json`;
      write(cwd, casePath, '[]\n');
      commitAll(cwd, 'the adopter edits the case');
      const before = snapshot(cwd);
      // ACT
      const forced = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(forced.code).toBe('succeeded');
      expect(read(cwd, SUITE_TEST)).toBe(olderTest);
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('an older example eval suite in a repo that opts into the EVL pack', () => {
    it('warns that EVL-004 fails on the suite until it is upgraded, and says how', async () => {
      // ARRANGE
      seedOlderSuite(cwd);
      const config = JSON.parse(read(cwd, 'harness.config.json')) as { adrPacks: string[] };
      write(
        cwd,
        'harness.config.json',
        `${JSON.stringify({ ...config, adrPacks: [...config.adrPacks, 'evl'] }, null, 2)}\n`,
      );
      commitAll(cwd, 'the adopter opts into EVL');
      const warning = `warning: Kept ${SUITE} unchanged and deferred 6 new files. Run hancrafted update --force=${SUITE_TEST} to upgrade the suite. Check the grader examples against EVL-004.`;
      // ACT
      const checked = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(checked.out).toContain(warning);
    });
  });
});

describe('edge cases', () => {
  describe('the command line', () => {
    it('warns when --force names a path update does not ship, and goes on', async () => {
      // ARRANGE
      const path = 'no/such/file.txt';
      // ACT
      const outcome = await runUpdate(cwd, [`--force=${path}`]);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.err).toBe(`update: warning: --force names ${path}, which update does not ship\n`);
    });
  });
});
