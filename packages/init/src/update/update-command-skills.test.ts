import {
  chmodSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fakeSkillHash, fakeSkillText } from '../testing.ts';
import { partKey, relPath } from './locator.pure.ts';
import { parseManifest, serializeManifest } from './manifest.pure.ts';
import { skillFolderHash } from './skill-folder.pure.ts';
import type { Locator } from './part.types.ts';
import { describe, expect, it } from 'vitest';
import { current, cwd, startEachTestFromCurrent } from './testing/case-repository.impure.ts';
import { skillsInstalls } from './testing/foreign-installs.pure.ts';
import {
  editFolder,
  installedAs,
  lockOf,
  missingFolder,
  MY_EDIT,
  olderEntry,
  userSkill,
} from './testing/installed-skills.impure.ts';
import { commitAll, read, snapshot, write } from './testing/project-files.impure.ts';
import { digestOf, recordAs, rewriteManifest } from './testing/recorded-parts.impure.ts';
import { HASH } from './testing/shipped-assets.impure.ts';
import { runUpdate, VERSION } from './testing/update-run.impure.ts';
import type { LockEntry } from './testing/installed-skills.types.ts';
import type { Outcome } from './testing/update-run.types.ts';

startEachTestFromCurrent();

describe('success cases', () => {
  describe('union and link parts', () => {
    const IGNORED = 'coverage/';

    const dropLine = (line: string): void => {
      write(cwd, '.gitignore', read(cwd, '.gitignore').replace(`${line}\n`, ''));
      commitAll(cwd);
    };

    it('leaves out a line of .gitignore the user removed and lists it as kept removed', async () => {
      // ARRANGE
      dropLine(IGNORED);
      const kept = `kept removed line:.gitignore#${IGNORED}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(kept);
      expect(outcome.out).toContain('update: already at 9.9.9');
      expect(read(cwd, '.gitignore').split('\n')).not.toContain(IGNORED);
    });

    it('reads union lines from the init commit when the manifest records none', async () => {
      // ARRANGE
      const path = join(cwd, '.hancrafted/manifest.json');
      const manifest = parseManifest(readFileSync(path, 'utf8'), VERSION);
      const owned = Object.entries(manifest.parts).filter(([, recorded]) => recorded.policy !== 'union');
      writeFileSync(path, serializeManifest({ ...manifest, parts: Object.fromEntries(owned) }));
      commitAll(cwd, 'a manifest from before union records');
      dropLine(IGNORED);
      const kept = `kept removed line:.gitignore#${IGNORED}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(kept);
      expect(read(cwd, '.gitignore').split('\n')).not.toContain(IGNORED);
    });

    it('adds back a removed line under --force=.gitignore', async () => {
      // ARRANGE
      dropLine(IGNORED);
      // ACT
      const outcome = await runUpdate(cwd, ['--force=.gitignore']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(read(cwd, '.gitignore').split('\n')).toContain(IGNORED);
    });

    it('adds a line the tool never wrote before', async () => {
      // ARRANGE
      recordAs(cwd, { kind: 'line', path: relPath('.gitignore'), line: IGNORED }, undefined);
      dropLine(IGNORED);
      const created = `create line:.gitignore#${IGNORED}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(created);
      expect(read(cwd, '.gitignore').split('\n')).toContain(IGNORED);
    });

    it('leaves out an allow-list entry the user removed from .claude/settings.json', async () => {
      // ARRANGE
      const settings = JSON.parse(read(cwd, '.claude/settings.json')) as { permissions: { allow: string[] } };
      const [removed, ...rest] = settings.permissions.allow;
      settings.permissions.allow = rest;
      write(cwd, '.claude/settings.json', `${JSON.stringify(settings, null, 2)}\n`);
      commitAll(cwd);
      const item = {
        kind: 'jsonItem',
        path: relPath('.claude/settings.json'),
        pointer: '/permissions/allow',
        item: removed,
      };
      const kept = `kept removed ${partKey(item as Locator)}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain(kept);
      expect(read(cwd, '.claude/settings.json')).not.toContain(JSON.stringify(removed));
    });

    it('creates a rules link the user deleted and committed only under --force', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      const target = snapshot(cwd)[link];
      rmSync(join(cwd, link));
      commitAll(cwd);
      // ACT
      const refused = await runUpdate(cwd);
      const forced = await runUpdate(cwd, [`--force=${link}`]);
      // ASSERT
      expect(refused.code).toBe(1);
      expect(forced.code).toBe(0);
      expect(snapshot(cwd)[link]).toBe(target);
    });
  });

  describe('skills', () => {
    it('rewrites a changed entry, reinstalls it without --force and converges', async () => {
      // ARRANGE
      olderEntry('ask-matt');
      const shipped = (JSON.parse(read(current, 'skills-lock.json')) as { skills: Record<string, LockEntry> }).skills[
        'ask-matt'
      ];
      // ACT
      const outcome = await runUpdate(cwd);
      commitAll(cwd);
      const again = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('replace skill:ask-matt');
      expect(outcome.out).toContain('effect skills experimental_install\n');
      expect(skillsInstalls(outcome)).toBe(1);
      expect(outcome.foreign.find(({ args }) => args.includes('experimental_install'))?.args).not.toContain('--force');
      expect(lockOf().skills['ask-matt']).toEqual(shipped);
      expect(read(cwd, '.agents/skills/ask-matt/SKILL.md')).toBe(fakeSkillText('ask-matt', shipped));
      expect(again.code).toBe(0);
      expect(again.foreign).toEqual([]);
    });

    it('records no tree for a skill in the manifest', async () => {
      // ARRANGE
      olderEntry('ask-matt');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      const manifest = JSON.parse(read(cwd, '.hancrafted/manifest.json')) as { parts: Record<string, object> };
      const skills = Object.entries(manifest.parts).filter(([key]) => key.startsWith('skill:'));
      expect(outcome.code).toBe(0);
      expect(skills.length).toBeGreaterThan(1);
      for (const [, recorded] of skills) expect(Object.keys(recorded).sort()).toEqual(['digest', 'policy']);
    });

    it('leaves an edited skill folder alone when no install is due', async () => {
      // ARRANGE
      editFolder('cleanup');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('already at 9.9.9');
      expect(outcome.foreign).toEqual([]);
    });

    it('exits 1 under --check when only an effect is due, and runs it nowhere', async () => {
      // ARRANGE
      missingFolder('ask-matt');
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain('update: 0 change(s), 1 effect(s), 0 conflict(s)');
      expect(outcome.foreign).toEqual([]);
    });

    it('reinstalls a missing shipped skill folder without --force, and touches no other folder', async () => {
      // ARRANGE
      missingFolder('ask-matt');
      const cleanup = read(cwd, '.agents/skills/cleanup/SKILL.md');
      // ACT
      const outcome = await runUpdate(cwd);
      commitAll(cwd);
      const again = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(skillsInstalls(outcome)).toBe(1);
      expect(outcome.foreign.find(({ args }) => args.includes('experimental_install'))?.args).not.toContain('--force');
      expect(read(cwd, '.agents/skills/ask-matt/SKILL.md')).toBe(
        fakeSkillText('ask-matt', lockOf().skills['ask-matt']),
      );
      expect(read(cwd, '.agents/skills/cleanup/SKILL.md')).toBe(cleanup);
      expect(again.out).toContain('already at 9.9.9');
    });

    it('takes an edited folder back under --force=<folder>', async () => {
      // ARRANGE
      missingFolder('ask-matt');
      editFolder('cleanup');
      // ACT
      const outcome = await runUpdate(cwd, ['--force=.agents/skills/cleanup']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(skillsInstalls(outcome)).toBe(1);
      expect(read(cwd, '.agents/skills/cleanup/SKILL.md')).toBe(fakeSkillText('cleanup', lockOf().skills.cleanup));
    });

    it('removes a retired skill entry and its folder, and drops its record', async () => {
      // ARRANGE
      const lock = lockOf();
      lock.skills.gone = installedAs('gone', {
        source: 'x/y',
        ref: 'r',
        commit: 'r',
        sourceType: 'github',
        skillPath: 'skills/gone/SKILL.md',
      });
      write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
      mkdirSync(join(cwd, '.claude/skills'), { recursive: true });
      symlinkSync('../../.agents/skills/gone', join(cwd, '.claude/skills/gone'));
      rewriteManifest(cwd, (parts) => {
        parts['skill:gone'] = { policy: 'tool', digest: digestOf(JSON.stringify(lock.skills.gone)) };
      });
      commitAll(cwd, 'a skill the binary no longer ships');
      // ACT
      const outcome = await runUpdate(cwd);
      commitAll(cwd);
      const again = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).toContain('delete skill:gone');
      expect(outcome.out).toContain('effect remove .agents/skills/gone');
      expect(Object.keys(lockOf().skills)).not.toContain('gone');
      expect(readdirSync(join(cwd, '.agents/skills'))).not.toContain('gone');
      expect(readdirSync(join(cwd, '.claude/skills'))).not.toContain('gone');
      expect(again.out).toContain('already at 9.9.9');
    });

    it('leaves a skill folder the install does not restore as it was, its CRLF and its mode kept', async () => {
      // ARRANGE
      const script = 'echo one\r\necho two\r\n';
      const lock = lockOf();
      const entry = { source: 'me/my-skills', ref: 'main', sourceType: 'github' };
      const skill = fakeSkillText('mine', entry);
      const files = [
        ['SKILL.md', Buffer.from(skill)],
        ['run.sh', Buffer.from(script)],
      ] as const;
      lock.skills.mine = { ...entry, computedHash: skillFolderHash(files, (data) => HASH.sha256(data)) };
      write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
      write(cwd, '.agents/skills/mine/SKILL.md', skill);
      write(cwd, '.agents/skills/mine/run.sh', script);
      chmodSync(join(cwd, '.agents/skills/mine/run.sh'), 0o755);
      commitAll(cwd, 'the user installs a skill with a CRLF script');
      missingFolder('ask-matt');
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(skillsInstalls(outcome)).toBe(1);
      expect(read(cwd, '.agents/skills/mine/run.sh')).toBe(script);
      expect(lstatSync(join(cwd, '.agents/skills/mine/run.sh')).mode & 0o777).toBe(0o755);
    });

    describe('a skill folder the user edited, when an install is due', () => {
      const refusedKeeping = async (name: string, argv: string[] = []): Promise<Outcome> => {
        const before = snapshot(cwd);
        const outcome = await runUpdate(cwd, argv);
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain(`conflict edited folder:.agents/skills/${name}`);
        expect(read(cwd, `.agents/skills/${name}/SKILL.md`)).toBe(MY_EDIT);
        expect(snapshot(cwd)).toEqual(before);
        expect(outcome.foreign).toEqual([]);
        return outcome;
      };

      it('refuses a user-owned skill the install would put back', async () => {
        // ARRANGE
        userSkill('mine');
        editFolder('mine');
        missingFolder('ask-matt');
        // ACT
        const outcome = await refusedKeeping('mine');
        // ASSERT
        expect(outcome.out).toContain('--force=.agents/skills/mine');
      });

      describe('a user skill whose lock key is not its folder name', () => {
        const KEY = 'Deploy Helper';

        const FOLDER = '.agents/skills/deploy-helper';

        const deployHelper = (): void => {
          const lock = lockOf();
          lock.skills[KEY] = { source: 'me/my-skills', ref: 'main', sourceType: 'github', computedHash: 'pinned' };
          write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
          write(cwd, `${FOLDER}/SKILL.md`, MY_EDIT);
          symlinkSync('../../.agents/skills/deploy-helper', join(cwd, '.claude/skills/deploy-helper'));
          commitAll(cwd, 'the user installs Deploy Helper and edits it');
          missingFolder('ask-matt');
        };

        it('refuses it at the folder skills@1.9.1 installs it in', async () => {
          // ARRANGE
          deployHelper();
          // ACT
          const outcome = await refusedKeeping('deploy-helper');
          // ASSERT
          expect(outcome.out).toContain(`--force=${FOLDER}`);
        });

        it('takes it under --force=<that folder>, and the install restores it there', async () => {
          // ARRANGE
          deployHelper();
          // ACT
          const outcome = await runUpdate(cwd, [`--force=${FOLDER}`]);
          // ASSERT
          expect(outcome.code).toBe(0);
          expect(outcome.err).not.toContain('which update does not ship');
          expect(read(cwd, `${FOLDER}/SKILL.md`)).toBe(fakeSkillText(KEY, lockOf().skills[KEY]));
          expect(readdirSync(join(cwd, '.agents/skills'))).not.toContain(KEY);
        });
      });

      it('refuses a curated skill the install would put back while it restores another, missing one', async () => {
        // ARRANGE
        editFolder('cleanup');
        missingFolder('ask-matt');
        // ACT
        const outcome = await refusedKeeping('cleanup');
        // ASSERT
        expect(outcome.err).toContain('nothing was changed');
      });

      it('refuses it when a changed entry is reinstalled and the manifest records no tree', async () => {
        // ARRANGE
        editFolder('cleanup');
        olderEntry('ask-matt');
        // ACT
        const outcome = await refusedKeeping('cleanup');
        // ASSERT
        expect(outcome.out).toContain('replace skill:ask-matt');
      });

      it('refuses it under a bare --force, which takes no folder', async () => {
        // ARRANGE
        editFolder('cleanup');
        olderEntry('ask-matt');
        // ACT
        const outcome = await refusedKeeping('cleanup', ['--force']);
        // ASSERT
        expect(outcome.out).toContain('--force=.agents/skills/cleanup');
        expect(outcome.err).toContain('a skill folder needs the --force=<folder> its line names');
        expect(outcome.err).not.toContain('run update --force to take them');
      });

      it('refuses a retired skill whose folder the user edited', async () => {
        // ARRANGE
        const lock = lockOf();
        lock.skills.gone = installedAs('gone', { source: 'x/y', ref: 'r', commit: 'r', sourceType: 'github' });
        write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
        rewriteManifest(cwd, (parts) => {
          parts['skill:gone'] = { policy: 'tool', digest: digestOf(JSON.stringify(lock.skills.gone)) };
        });
        commitAll(cwd, 'a skill the binary no longer ships');
        editFolder('gone');
        // ACT
        const outcome = await refusedKeeping('gone');
        // ASSERT
        expect(outcome.out).toContain('delete skill:gone');
      });

      it('refuses a folder the user made at the name of a skill update now ships', async () => {
        // ARRANGE
        const lock = lockOf();
        delete lock.skills['ask-matt'];
        write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
        rewriteManifest(cwd, (parts) => {
          delete parts['skill:ask-matt'];
        });
        commitAll(cwd, 'a binary that did not ship ask-matt yet');
        editFolder('ask-matt');
        // ACT
        const outcome = await refusedKeeping('ask-matt');
        // ASSERT
        expect(outcome.out).toContain('create skill:ask-matt');
      });

      it('exits 1 under --check and names the folder', async () => {
        // ARRANGE
        editFolder('cleanup');
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd, ['--check']);
        // ASSERT
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain('conflict edited folder:.agents/skills/cleanup');
      });

      it('refuses a folder whose SKILL.md is a link out of it, which the installer reads as present', async () => {
        // ARRANGE
        write(cwd, 'docs/mine/cleanup.md', MY_EDIT);
        rmSync(join(cwd, '.agents/skills/cleanup/SKILL.md'));
        symlinkSync('../../../docs/mine/cleanup.md', join(cwd, '.agents/skills/cleanup/SKILL.md'));
        write(cwd, '.agents/skills/cleanup/NOTES.md', 'my notes\n');
        commitAll(cwd, 'the user keeps cleanup elsewhere');
        olderEntry('ask-matt');
        const before = snapshot(cwd);
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain('conflict edited folder:.agents/skills/cleanup');
        expect(snapshot(cwd)).toEqual(before);
      });
    });

    describe('a skill folder that lost its SKILL.md', () => {
      it('refuses it when it still holds a file of the user, which the restore would delete', async () => {
        // ARRANGE
        rmSync(join(cwd, '.agents/skills/cleanup/SKILL.md'));
        write(cwd, '.agents/skills/cleanup/NOTES.md', MY_EDIT);
        commitAll(cwd, 'the user keeps notes where cleanup was');
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain('conflict edited folder:.agents/skills/cleanup');
        expect(read(cwd, '.agents/skills/cleanup/NOTES.md')).toBe(MY_EDIT);
      });
    });

    describe('a folder the user made where the installer puts a link', () => {
      const MY_COPY = '.claude/skills/ask-matt';

      const ownCopy = (): void => {
        rmSync(join(cwd, MY_COPY), { recursive: true, force: true });
        write(cwd, `${MY_COPY}/SKILL.md`, MY_EDIT);
        commitAll(cwd, 'the user keeps a copy of ask-matt of their own');
      };

      it('refuses it when the install restores that skill, and names --force=<folder>', async () => {
        // ARRANGE
        ownCopy();
        missingFolder('ask-matt');
        const before = snapshot(cwd);
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain(`conflict edited folder:${MY_COPY}`);
        expect(outcome.out).toContain(`--force=${MY_COPY}`);
        expect(snapshot(cwd)).toEqual(before);
        expect(outcome.foreign).toEqual([]);
      });

      it('refuses it when a changed entry reinstalls that skill', async () => {
        // ARRANGE
        ownCopy();
        olderEntry('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain(`conflict edited folder:${MY_COPY}`);
        expect(read(cwd, `${MY_COPY}/SKILL.md`)).toBe(MY_EDIT);
      });

      it('takes it under --force=<folder>', async () => {
        // ARRANGE
        ownCopy();
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd, [`--force=${MY_COPY}`]);
        // ASSERT
        expect(outcome.code).toBe(0);
        expect(outcome.err).not.toContain('which update does not ship');
        expect(lstatSync(join(cwd, MY_COPY)).isSymbolicLink()).toBe(true);
      });

      describe('a link the user pointed at a folder of their own', () => {
        const ownLink = (): string => {
          const own = join(cwd, 'mine/ask-matt');
          write(cwd, 'mine/ask-matt/SKILL.md', MY_EDIT);
          rmSync(join(cwd, MY_COPY), { recursive: true, force: true });
          symlinkSync('../../mine/ask-matt', join(cwd, MY_COPY));
          commitAll(cwd, 'the user points ask-matt at a folder of their own');
          missingFolder('ask-matt');
          return own;
        };

        it('refuses it when the install restores that skill, and keeps the link', async () => {
          // ARRANGE
          ownLink();
          const before = snapshot(cwd);
          // ACT
          const outcome = await runUpdate(cwd);
          // ASSERT
          expect(outcome.code).toBe(1);
          expect(outcome.out).toContain(`conflict edited folder:${MY_COPY}`);
          expect(outcome.out).toContain(`--force=${MY_COPY}`);
          expect(snapshot(cwd)).toEqual(before);
          expect(outcome.foreign).toEqual([]);
        });

        it('takes it under --force=<link>, and leaves the folder it pointed at', async () => {
          // ARRANGE
          const own = ownLink();
          // ACT
          const outcome = await runUpdate(cwd, [`--force=${MY_COPY}`]);
          // ASSERT
          expect(outcome.code).toBe(0);
          expect(readlinkSync(join(cwd, MY_COPY))).toBe('../../.agents/skills/ask-matt');
          expect(readFileSync(join(own, 'SKILL.md'), 'utf8')).toBe(MY_EDIT);
        });
      });

      it('leaves it alone when the install does not restore that skill', async () => {
        // ARRANGE
        rmSync(join(cwd, '.claude/skills/cleanup'));
        write(cwd, '.claude/skills/cleanup/SKILL.md', MY_EDIT);
        commitAll(cwd, 'the user keeps a copy of cleanup of their own');
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(0);
        expect(skillsInstalls(outcome)).toBe(1);
        expect(read(cwd, '.claude/skills/cleanup/SKILL.md')).toBe(MY_EDIT);
      });
    });

    describe('a curated skill the user removed', () => {
      const uninstall = (name: string): void => {
        const lock = lockOf();
        delete lock.skills[name];
        write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
        rmSync(join(cwd, `.agents/skills/${name}`), { recursive: true });
        rmSync(join(cwd, `.claude/skills/${name}`));
        commitAll(cwd, `the user uninstalls ${name}`);
      };

      it('runs no install once the removal is kept, and stays converged', async () => {
        // ARRANGE
        uninstall('cleanup');
        // ACT
        const kept = await runUpdate(cwd, ['--keep=skills-lock.json']);
        commitAll(cwd);
        const check = await runUpdate(cwd, ['--check']);
        const again = await runUpdate(cwd);
        // ASSERT
        expect(kept.code).toBe(0);
        expect(kept.out).not.toContain('effect skills');
        expect(check.code).toBe(0);
        expect(again.code).toBe(0);
        expect(again.foreign).toEqual([]);
        expect(readdirSync(join(cwd, '.agents/skills'))).not.toContain('cleanup');
      });
    });

    describe('a skill the lock installs from node_modules', () => {
      const synced = (name: string, folder: (path: string) => void): void => {
        const lock = lockOf();
        const entry = { source: `pkg-${name}`, sourceType: 'node_modules', skillPath: 'SKILL.md' };
        lock.skills[name] = { ...entry, computedHash: fakeSkillHash(name, entry, HASH) };
        write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
        folder(join(cwd, `.agents/skills/${name}`));
        commitAll(cwd, `the user syncs ${name} from node_modules`);
      };

      it('refuses an edited real folder the sync would replace', async () => {
        // ARRANGE
        synced('vendored', (path) => write(path, 'SKILL.md', MY_EDIT));
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(1);
        expect(outcome.out).toContain('conflict edited folder:.agents/skills/vendored');
        expect(read(cwd, '.agents/skills/vendored/SKILL.md')).toBe(MY_EDIT);
      });

      it('runs the install when the folder is a link into node_modules', async () => {
        // ARRANGE
        write(cwd, 'node_modules/pkg-vendored/SKILL.md', 'vendored\n');
        synced('vendored', (path) => symlinkSync('../../node_modules/pkg-vendored', path));
        missingFolder('ask-matt');
        // ACT
        const outcome = await runUpdate(cwd);
        // ASSERT
        expect(outcome.code).toBe(0);
        expect(skillsInstalls(outcome)).toBe(1);
        expect(read(cwd, '.agents/skills/vendored/SKILL.md')).toBe('vendored\n');
      });
    });
  });
});

describe('failure cases', () => {
  describe('a link the user replaced by a file', () => {
    it('is a conflict and is left alone', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      rmSync(join(cwd, link));
      writeFileSync(join(cwd, link), 'a real file\n');
      commitAll(cwd);
      const conflict = `conflict edited link:${link}`;
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(outcome.out).toContain(conflict);
      expect(read(cwd, link)).toBe('a real file\n');
    });

    it('is replaced by the link under --force=<path>', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      const target = snapshot(cwd)[link];
      rmSync(join(cwd, link));
      writeFileSync(join(cwd, link), 'a real file\n');
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, [`--force=${link}`]);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(snapshot(cwd)[link]).toBe(target);
    });
  });
});

describe('edge cases', () => {
  describe('a link git checked out as a file', () => {
    it('reads a file holding the link target as the link, as git writes it with core.symlinks=false', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      const target = readlinkSync(join(cwd, link));
      rmSync(join(cwd, link));
      writeFileSync(join(cwd, link), target);
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).not.toContain(link);
    });
  });

  describe('a rules link whose ADR is itself a link', () => {
    it('reads the rules link by its own target, so it stays in sync', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      const adr = join(cwd, link, '..', readlinkSync(join(cwd, link)));
      writeFileSync(join(cwd, 'adr-elsewhere.md'), readFileSync(adr, 'utf8'));
      rmSync(adr);
      symlinkSync(join(cwd, 'adr-elsewhere.md'), adr);
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd, ['--check']);
      // ASSERT
      expect(outcome.code).toBe(0);
      expect(outcome.out).not.toContain(`link:${link}`);
    });
  });

  describe('a link the user pointed elsewhere', () => {
    it('is a conflict, not a replace', async () => {
      // ARRANGE
      const link = Object.keys(snapshot(cwd)).find((path) => path.startsWith('.claude/rules/')) ?? '';
      rmSync(join(cwd, link));
      symlinkSync('../../README-elsewhere.md', join(cwd, link));
      writeFileSync(join(cwd, 'README-elsewhere.md'), 'x\n');
      commitAll(cwd);
      // ACT
      const outcome = await runUpdate(cwd);
      // ASSERT
      expect(outcome.code).toBe(1);
      expect(readFileSync(join(cwd, 'README-elsewhere.md'), 'utf8')).toBe('x\n');
    });
  });
});
