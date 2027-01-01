import { rmSync } from 'node:fs';
import { join } from 'node:path';

import { fakeSkillHash, fakeSkillText } from '../../testing.ts';
import { cwd } from './case-repository.impure.ts';
import type { LockEntry } from './installed-skills.types.ts';
import { commitAll, read, write } from './project-files.impure.ts';
import { digestOf, rewriteManifest } from './recorded-parts.impure.ts';
import { HASH } from './shipped-assets.impure.ts';

export const lockOf = (): { skills: Record<string, LockEntry> } =>
  JSON.parse(read(cwd, 'skills-lock.json')) as { skills: Record<string, LockEntry> };

export const installedAs = (name: string, entry: LockEntry): LockEntry => {
  const pinned = { ...entry, computedHash: fakeSkillHash(name, entry, HASH) };
  rmSync(join(cwd, `.agents/skills/${name}`), { recursive: true, force: true });
  write(cwd, `.agents/skills/${name}/SKILL.md`, fakeSkillText(name, pinned));
  return pinned;
};

export const olderEntry = (name: string): void => {
  const lock = lockOf();
  lock.skills[name] = installedAs(name, { ...lock.skills[name], ref: 'older-ref', commit: 'older-ref' });
  write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
  rewriteManifest(cwd, (parts) => {
    const key = `skill:${name}`;
    parts[key] = { policy: 'tool', digest: digestOf(JSON.stringify(lock.skills[name])) };
  });
  commitAll(cwd, `an older ${name}`);
};

export const userSkill = (name: string): void => {
  const lock = lockOf();
  lock.skills[name] = installedAs(name, {
    source: 'me/my-skills',
    ref: 'main',
    sourceType: 'github',
    skillPath: `skills/${name}/SKILL.md`,
  });
  write(cwd, 'skills-lock.json', `${JSON.stringify(lock, null, 2)}\n`);
  commitAll(cwd, `the user installs ${name}`);
};

export const MY_EDIT = 'my own words\n';

export const editFolder = (name: string): void => {
  write(cwd, `.agents/skills/${name}/SKILL.md`, MY_EDIT);
  commitAll(cwd, `the user edits ${name}`);
};

export const missingFolder = (name: string): void => {
  rmSync(join(cwd, `.agents/skills/${name}`), { recursive: true });
  commitAll(cwd, `${name} folder gone`);
};
