import { createHash } from 'node:crypto';
import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { nodePorts } from '@hancrafted/host';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { CONFIG, withValue, writtenIn } from '../config/project-setup.testing.ts';
import { fakeInstalls } from '../testing.ts';
import { cwd, startEachTestFromCurrent, useEmptyRepository } from './testing/case-repository.impure.ts';
import { editFolder, lockOf, missingFolder, MY_EDIT, userSkill } from './testing/installed-skills.impure.ts';
import { commitAll, git, read, snapshot, write } from './testing/project-files.impure.ts';
import { CURRENT_ASSETS } from './testing/shipped-assets.impure.ts';
import { drive, runUpdate } from './testing/update-run.impure.ts';

const LOCK = 'skills-lock.json';

const BYTE_ORDER_MARK = '\uFEFF';

const INSTALLER = /skills-lock\.json is not version 2.*`(npx --yes skills@1\.9\.1 experimental_install [^`]*)`/;

const HISTORY =
  /skills-lock\.json is not version 2.*`git log -p -- skills-lock\.json` and bring it back, or set the file aside/;

const printed = (value: object): string => `${JSON.stringify(value, null, 2)}\n`;

const version1Hash = (text: string): string => createHash('sha256').update('SKILL.md').update(text).digest('hex');

function version1Lock(): string {
  const skills = Object.fromEntries(
    Object.entries(lockOf().skills).map(([name, entry]) => [
      name,
      { ...entry, computedHash: version1Hash(read(cwd, `.agents/skills/${name}/SKILL.md`)) },
    ]),
  );
  return printed({ version: 1, skills });
}

function commitLock(text: string): void {
  write(cwd, LOCK, text);
  commitAll(cwd, 'another lock');
}

function setIntegrations(change: (integrations: string[]) => string[]): void {
  const text = read(cwd, CONFIG);
  const chosen = [...(writtenIn(text).init?.integrations ?? [])];
  write(cwd, CONFIG, withValue(text, ['init', 'integrations'], change(chosen)));
}

const dropSkills = (): void => setIntegrations((integrations) => integrations.filter((id) => id !== 'skills'));

function runInstallerNamedIn(answer: string): void {
  const [command, ...args] = (INSTALLER.exec(answer)?.[1] ?? '').split(' ');
  const ports = nodePorts(CURRENT_ASSETS);
  const environment = ports.machine.baseEnvironment();
  const request = { command, args, cwd: cwd as AbsolutePath, environment, output: 'capture' } as const;
  const ran = fakeInstalls(ports)(request);
  if (ran === undefined) throw new Error(`the answer names no installer: ${answer}`);
}

const MINE = '# mine\n';

const MINE_ENTRY = { source: 'me/my-skills', sourceType: 'github', computedHash: version1Hash(MINE) };

const neverSetUp = (folder?: string): void => {
  useEmptyRepository();
  write(cwd, 'package.json', '{}\n');
  if (folder !== undefined) write(cwd, '.agents/skills/mine/SKILL.md', folder);
  commitLock(printed({ version: 1, skills: { mine: MINE_ENTRY } }));
};

const init = () => drive({ command: 'init', cwd, argv: ['--yes'] }, {});

startEachTestFromCurrent();

describe('success cases', () => {
  describe('update after its answer to another lock was followed', () => {
    it('goes on once the installer wrote version 2 from version 1', async () => {
      // ARRANGE
      commitLock(version1Lock());
      const refused = await runUpdate(cwd);
      runInstallerNamedIn(refused.err);
      commitAll(cwd, 'version 2 again');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(refused.code).toBe('invalidCall');
      expect(outcome.code).toBe('succeeded');
      expect(lockOf()).toMatchObject({ version: 2 });
    });

    it('goes on once the last version 2 came back from the git history', async () => {
      // ARRANGE
      commitLock(printed({ ...lockOf(), version: 3 }));
      const refused = await runUpdate(cwd);
      git(cwd, 'checkout', 'HEAD~1', '--', LOCK);
      commitAll(cwd, 'version 2 again');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(refused.code).toBe('invalidCall');
      expect(outcome.code).toBe('succeeded');
    });

    it('installs the skills once a lock without a version 2 in the history was set aside', async () => {
      // ARRANGE
      dropSkills();
      commitAll(cwd, 'the project drops the skills');
      await runUpdate(cwd);
      setIntegrations((integrations) => [...integrations, 'skills']);
      commitLock(printed({ version: 3, skills: {} }));
      const refused = await runUpdate(cwd);
      rmSync(join(cwd, LOCK));
      commitAll(cwd, 'the lock set aside');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(refused.code).toBe('invalidCall');
      expect(outcome.code).toBe('succeeded');
      expect(lockOf()).toMatchObject({ version: 2 });
      expect(read(cwd, '.agents/skills/cleanup/SKILL.md')).toContain('# cleanup');
    });

    it('removes the skills of a dropped integration once the installer wrote version 2', async () => {
      // ARRANGE
      dropSkills();
      commitLock(version1Lock());
      const refused = await runUpdate(cwd);
      runInstallerNamedIn(refused.err);
      commitAll(cwd, 'version 2 again');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(refused.code).toBe('invalidCall');
      expect(outcome.code).toBe('succeeded');
      expect(Object.keys(snapshot(cwd)).filter((path) => path.startsWith('.agents/skills/cleanup'))).toEqual([]);
    });
  });

  describe('init in a project that was never set up and has a version 1 lock', () => {
    it('sets the project up, and its installer writes version 2', async () => {
      // ARRANGE
      neverSetUp();
      // ACT
      const outcome = await init();
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(lockOf()).toMatchObject({ version: 2, skills: { mine: { source: 'me/my-skills' } } });
    });
  });
});

describe('failure cases', () => {
  describe('update with a version 1 lock', () => {
    it.each([[[]], [['--check']], [['--force']], [['--keep=skills-lock.json']]])(
      'exits 2 under %j, names the installer and changes nothing',
      async (argv) => {
        // ARRANGE
        commitLock(version1Lock());
        const before = snapshot(cwd);
        // ACT
        const outcome = await runUpdate(cwd, argv);
        // ASSERT
        expect(outcome.code).toBe('invalidCall');
        expect(outcome.err).toMatch(INSTALLER);
        expect(outcome.foreign).toEqual([]);
        expect(snapshot(cwd)).toEqual(before);
      },
    );
  });

  describe('update with a lock that the installer refuses too', () => {
    it.each([
      ['a later version', () => printed({ ...lockOf(), version: 3 })],
      ['no version', () => printed({ skills: lockOf().skills })],
      ['version 1 behind a byte order mark', () => `${BYTE_ORDER_MARK}${version1Lock()}`],
      ['version 1 and no skills', () => printed({ version: 1 })],
      ['an empty object', () => '{}\n'],
      ['a list', () => '[]\n'],
      ['null', () => 'null\n'],
      ['broken JSON', () => '{ "skills": \n'],
      ['no text', () => ''],
    ])('exits 2 in every mode, points to the git history and changes nothing: %s', async (_name, lock) => {
      // ARRANGE
      commitLock(lock());
      const before = snapshot(cwd);
      // ACT
      const outcomes = [];
      for (const argv of [[], ['--check'], ['--force']]) outcomes.push(await runUpdate(cwd, argv));
      // ASSERT
      for (const outcome of outcomes) {
        expect(outcome.code).toBe('invalidCall');
        expect(outcome.err).toMatch(HISTORY);
        expect(outcome.err).not.toContain('experimental_install');
        expect(outcome.foreign).toEqual([]);
      }
      expect(snapshot(cwd)).toEqual(before);
    });
  });

  describe('init in a project that was never set up and has a version 1 lock', () => {
    it('names a skill folder it cannot judge and leaves it as it is', async () => {
      // ARRANGE
      neverSetUp(MY_EDIT);
      const before = snapshot(cwd);
      // ACT
      const outcome = await init();
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.err).toContain('conflict edited folder:.agents/skills/mine');
      expect(snapshot(cwd)).toEqual(before);
    });
  });
});

describe('edge cases', () => {
  describe('update with a version 2 lock behind a byte order mark', () => {
    it('reads every skill in it, so the install that is due names the edited skill of the user', async () => {
      // ARRANGE
      userSkill('mine');
      editFolder('mine');
      missingFolder('cleanup');
      commitLock(`${BYTE_ORDER_MARK}${read(cwd, LOCK)}`);
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe('answeredNo');
      expect(outcome.out).toContain('conflict edited folder:.agents/skills/mine');
    });
  });

  describe('update with another lock in a project without the skills', () => {
    it('does not read it once the skills are gone, so the update goes on', async () => {
      // ARRANGE
      dropSkills();
      commitAll(cwd, 'the project drops the skills');
      await runUpdate(cwd);
      commitLock('{ "version": 1, "skills": {} }\n');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe('succeeded');
      expect(outcome.err).toBe('');
    });
  });
});
