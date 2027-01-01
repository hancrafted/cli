import { cpSync, lstatSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fakeSkillText } from '../testing.ts';
import { canonical } from './canonical.pure.ts';
import { relPath } from './locator.pure.ts';
import { describe, expect, it } from 'vitest';
import { current, cwd, startEachTestFromCurrent, status, useCopyOf } from './testing/case-repository.impure.ts';
import { skillsInstalls } from './testing/foreign-installs.pure.ts';
import { editFolder, lockOf, missingFolder, MY_EDIT } from './testing/installed-skills.impure.ts';
import { legacyHash } from './testing/older-binaries.impure.ts';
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
      expect(outcome.out).toContain('    -  "version": 1,');
      expect(outcome.out).toContain('    +  "version": 2,');
      expect(snapshot(cwd)).toEqual(before);
    });

    it('keeps the edited entry under --keep=skills-lock.json and only offers the seed', async () => {
      // ARRANGE
      editEntry();
      // ACT
      const outcome = await runUpdate(cwd, ['--keep=skills-lock.json']);
      // ASSERT
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as {
        version: number;
        skills: Record<string, { ref: string }>;
      };
      expect(outcome.code).toBe('succeeded');
      expect(outcome.out).toContain('offer file:skills-lock.json');
      expect(outcome.out).toContain('    -  "version": 1,');
      expect(outcome.out).toContain('    +  "version": 2,');
      expect(outcome.out).toMatch(/^ {7}"skills": \{$/m);
      expect(outcome.out).not.toContain('"ref": "mine"');
      expect(lock.skills['ask-matt'].ref).toBe('mine');
      expect(lock.version).toBe(1);
    });

    it('keeps the edited entry when --force takes the seed and --keep holds the entries', async () => {
      // ARRANGE
      editEntry();
      // ACT
      const outcome = await runUpdate(cwd, ['--keep=skills-lock.json', '--force']);
      // ASSERT
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as {
        version: number;
        skills: Record<string, { ref: string }>;
      };
      expect(outcome.code).toBe('succeeded');
      expect(lock.version).toBe(2);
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
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { version: number; skills: Record<string, unknown> };
      expect(outcome.code).toBe('succeeded');
      expect(lock.version).toBe(2);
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
      const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { version: number; skills: Record<string, unknown> };
      expect(refused.code).toBe('answeredNo');
      expect(refused.out).toContain('conflict deleted skill:ask-matt');
      expect(forced.code).toBe('succeeded');
      expect(Object.keys(lock.skills)).toContain(removed);
    });

    it('refuses an edited folder the reinstall a bare --force starts would put back, while the lock is version 1', async () => {
      // ARRANGE
      editEntry();
      write(cwd, '.agents/skills/cleanup/SKILL.md', 'my own words\n');
      commitAll(cwd, 'the user edits cleanup');
      // ACT
      const outcome = await runUpdate(cwd, ['--force']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out.match(/^conflict edited folder:.*$/gm)).toEqual([
        'conflict edited folder:.agents/skills/cleanup',
      ]);
      expect(status()).toBe('');
    });
  });

  describe('skills', () => {
    describe('a version 1 skills-lock.json', () => {
      const editedUnderVersion1 = (): void => {
        useCopyOf('olderLock');
        editFolder('cleanup');
        missingFolder('ask-matt');
      };

      it.each([[[]], [['--keep=skills-lock.json']], [['--force']]])(
        'refuses only the folder the user edited, read by the legacy hash, under %j',
        async (argv) => {
          // ARRANGE
          editedUnderVersion1();
          const before = snapshot(cwd);
          // ACT
          const outcome = await runUpdate(cwd, argv);
          // ASSERT
          expect(outcome.code).toBe('answeredNo');
          expect(outcome.out.match(/^conflict .*$/gm)).toEqual(['conflict edited folder:.agents/skills/cleanup']);
          expect(read(cwd, '.agents/skills/cleanup/SKILL.md')).toBe(MY_EDIT);
          expect(snapshot(cwd)).toEqual(before);
          expect(outcome.foreign).toEqual([]);
        },
      );

      it('leaves a user skill folder that matches its legacy hash alone while it restores a missing one', async () => {
        // ARRANGE
        useCopyOf('olderLock');
        const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, object> };
        write(cwd, '.agents/skills/mine/SKILL.md', MY_EDIT);
        write(cwd, '.agents/skills/mine/notes.md', 'notes\n');
        lock.skills.mine = {
          source: 'me/my-skills',
          ref: 'main',
          sourceType: 'github',
          computedHash: legacyHash(join(cwd, '.agents/skills/mine')),
        };
        write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
        commitAll(cwd, 'the user installs a skill of their own under the version 1 lock');
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe('succeeded');
        expect(skillsInstalls(outcome)).toBe(1);
        expect(read(cwd, '.agents/skills/mine/SKILL.md')).toBe(MY_EDIT);
        expect(read(cwd, '.agents/skills/mine/notes.md')).toBe('notes\n');
      });

      describe('a real folder the user keeps at .claude/skills', () => {
        const AGENT_COPY = '.claude/skills/cleanup';

        const agentCopyUnderVersion1 = (): void => {
          useCopyOf('olderLock');
          rmSync(join(cwd, AGENT_COPY), { recursive: true, force: true });
          cpSync(join(cwd, '.agents/skills/cleanup'), join(cwd, AGENT_COPY), { recursive: true });
          write(cwd, `${AGENT_COPY}/SKILL.md`, MY_EDIT);
          commitAll(cwd, 'the user keeps an edited copy of cleanup at .claude/skills');
          missingFolder('ask-matt');
        };

        const refusing = [
          [[]],
          [['--check']],
          [['--force=.agents/skills/cleanup']],
          [['--force', '--keep=skills-lock.json']],
        ];

        it.each(refusing)(
          'refuses it as an edited folder under %j, since the install puts a link there',
          async (argv) => {
            // ARRANGE
            agentCopyUnderVersion1();
            const before = snapshot(cwd);
            // ACT
            const outcome = await runUpdate(cwd, argv);
            // ASSERT
            expect(outcome.code).toBe('answeredNo');
            expect(outcome.out.match(/^conflict .*$/gm)).toEqual([`conflict edited folder:${AGENT_COPY}`]);
            expect(snapshot(cwd)).toEqual(before);
            expect(outcome.foreign).toEqual([]);
          },
        );

        it.each([[['--force']], [['--keep=skills-lock.json']]])(
          'leaves it as it was under %j, since the install does not restore cleanup',
          async (argv) => {
            // ARRANGE
            agentCopyUnderVersion1();
            // ACT
            const outcome = await runUpdate(cwd, argv);
            // ASSERT
            expect(outcome.code).toBe('succeeded');
            expect(skillsInstalls(outcome)).toBe(1);
            expect(lstatSync(join(cwd, AGENT_COPY)).isDirectory()).toBe(true);
            expect(read(cwd, `${AGENT_COPY}/SKILL.md`)).toBe(MY_EDIT);
          },
        );
      });

      it('leaves a CRLF file in a folder a bare --force does not restore, though its entry is rewritten', async () => {
        // ARRANGE
        useCopyOf('olderLock');
        const crlf = read(cwd, '.agents/skills/cleanup/SKILL.md').replaceAll('\n', '\r\n');
        write(cwd, '.agents/skills/cleanup/SKILL.md', crlf);
        const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, object> };
        lock.skills.cleanup = { ...lock.skills.cleanup, computedHash: legacyHash(join(cwd, '.agents/skills/cleanup')) };
        write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
        rewriteManifest(cwd, (parts) => {
          parts['skill:cleanup'] = { policy: 'tool', digest: digestOf(JSON.stringify(lock.skills.cleanup)) };
        });
        commitAll(cwd, 'cleanup checked out with CRLF under the version 1 lock');
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd, ['--force']);
        // ASSERT
        expect(outcome.code).toBe('succeeded');
        expect(outcome.out).toContain('replace skill:cleanup');
        expect(read(cwd, '.agents/skills/cleanup/SKILL.md')).toBe(crlf);
      });

      describe('a user skill whose legacy hash was sorted in Swedish', () => {
        const swedishSkill = (): void => {
          useCopyOf('olderLock');
          const lock = JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, object> };
          for (const [name, text] of [
            ['SKILL.md', MY_EDIT],
            ['å.md', 'one\n'],
            ['aa.md', 'two\n'],
            ['z.md', 'three\n'],
          ]) {
            write(cwd, `.agents/skills/mine/${name}`, text);
          }
          lock.skills.mine = {
            source: 'me/my-skills',
            ref: 'main',
            sourceType: 'github',
            computedHash: legacyHash(join(cwd, '.agents/skills/mine'), 'sv-SE'),
          };
          write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
          commitAll(cwd, 'the user installs a skill under LANG=sv_SE');
          missingFolder('ask-matt');
        };

        it('reads the folder as installed when update runs in the same locale', async () => {
          // ARRANGE
          swedishSkill();
          const variables = { ...process.env, LC_ALL: undefined, LC_MESSAGES: undefined, LANG: 'sv_SE.UTF-8' };
          // ACT
          const outcome = await runUpdate(cwd, ['--check'], { variables });
          // ASSERT
          expect(outcome.out).not.toMatch(/^conflict /m);
        });

        it('refuses the folder as edited when update runs in another locale', async () => {
          // ARRANGE
          swedishSkill();
          const variables = { ...process.env, LC_ALL: 'C', LANG: 'sv_SE.UTF-8' };
          // ACT
          const outcome = await runUpdate(cwd, ['--check'], { variables });
          // ASSERT
          expect(outcome.out.match(/^conflict .*$/gm)).toEqual(['conflict edited folder:.agents/skills/mine']);
        });
      });

      it('takes the edited folder under --force=<folder>, migrates the lock and converges', async () => {
        // ARRANGE
        editedUnderVersion1();
        // ACT
        const outcome = await runUpdate(cwd, ['--force=.agents/skills/cleanup']);
        commitAll(cwd);
        const again = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe('succeeded');
        expect(read(cwd, '.agents/skills/cleanup/SKILL.md')).toBe(fakeSkillText('cleanup', lockOf().skills.cleanup));
        expect((JSON.parse(read(cwd, 'skills-lock.json')) as { version: number }).version).toBe(2);
        expect(again.code).toBe('succeeded');
        expect(again.foreign).toEqual([]);
      });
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
