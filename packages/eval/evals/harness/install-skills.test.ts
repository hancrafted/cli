import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';
import { installSkills, type Installed } from './install-skills.ts';

const FOLDER = 'skills/principles';
const ROOT = '/work' as AbsolutePath;
const SKILL_DIR = '.agents/skills';
const DONE = { code: 0, stdout: '', stderr: '', milliseconds: 0 };

type Files = Readonly<Record<string, string>>;

const skill = (name: string): string => `---\nname: ${name}\ndescription: d\n---\n`;

interface Collection {
  readonly held: Files;
  readonly added: Files;
  readonly except?: readonly string[];
}

function install({ held, added, except = [] }: Collection): Promise<Installed> {
  const ports = memoryPorts({
    respond: ({ command, args }, files) => {
      const writeAll = (folder: string, texts: Files): void => {
        for (const [name, text] of Object.entries(texts)) files.write(`${folder}/${name}`, text);
      };
      if (args[0] === 'rev-parse') return { ...DONE, stdout: '/repo\n' };
      if (args[0] === 'archive') files.write(`${ROOT}/.eval/skill.tar`, 'tar');
      if (command === 'tar') writeAll(`${args[3]}/${FOLDER}`, held);
      if (command === 'npx') writeAll(`${ROOT}/${SKILL_DIR}`, added);
      return DONE;
    },
  });
  return installSkills(
    ports,
    {
      repo: '/repo' as AbsolutePath,
      ref: 'abc',
      install: { kind: 'collection', folder: FOLDER, except },
      skillDir: SKILL_DIR,
      agentId: 'github-copilot',
    },
    ROOT,
  );
}

describe('success cases', () => {
  it('accepts a skill installed under the sanitized form of a frontmatter name its folder does not have', async () => {
    // ARRANGE
    const text = skill('Shift Left');
    const folders = [`${SKILL_DIR}/shift-left`, 'skills-lock.json'];

    // ACT
    const { hidden } = await install({ held: { 'folder/SKILL.md': text }, added: { 'shift-left/SKILL.md': text } });

    // ASSERT
    expect(hidden).toEqual(folders);
  });
});

describe('failure cases', () => {
  it('names every skill the folder holds and the tool left out', async () => {
    // ARRANGE
    const broken = '---\nname: [broken\n---\n';
    const held = { 'a/SKILL.md': skill('a'), 'b/SKILL.md': broken, 'c/SKILL.md': broken };
    const refusal = 'cannot install skills/principles at abc: skills@1.9.1 left out b, c';

    // ACT
    const attempt = install({ held, added: { 'a/SKILL.md': skill('a') } });

    // ASSERT
    await expect(attempt).rejects.toThrow(refusal);
  });

  it('names a skill that another one with the same frontmatter name displaced', async () => {
    // ARRANGE
    const [first, second] = [`${skill('twin')}first\n`, `${skill('twin')}second\n`];
    const refusal = 'left out b';

    // ACT
    const attempt = install({
      held: { 'a/SKILL.md': first, 'b/SKILL.md': second },
      added: { 'twin/SKILL.md': first },
    });

    // ASSERT
    await expect(attempt).rejects.toThrow(refusal);
  });
});

describe('edge cases', () => {
  it('does not miss a folder without SKILL.md or a skill that except names', async () => {
    // ARRANGE
    const held = { 'a/SKILL.md': skill('a'), 'held-back/SKILL.md': skill('held-back'), 'notes/README.md': 'notes\n' };
    const folders = [`${SKILL_DIR}/a`, 'skills-lock.json'];

    // ACT
    const { hidden } = await install({ held, added: { 'a/SKILL.md': skill('a') }, except: ['held-back'] });

    // ASSERT
    expect(hidden).toEqual(folders);
  });

  it('counts one installed copy for one skill when two folders hold the same text', async () => {
    // ARRANGE
    const text = skill('twin');
    const refusal = 'left out b';

    // ACT
    const attempt = install({
      held: { 'a/SKILL.md': text, 'b/SKILL.md': text },
      added: { 'twin/SKILL.md': text },
    });

    // ASSERT
    await expect(attempt).rejects.toThrow(refusal);
  });
});
