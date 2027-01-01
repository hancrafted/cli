import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { normalizeLineEndings } from './line-endings.impure.ts';

const CWD = '/project' as AbsolutePath;

const CRLF = 'one\r\ntwo\r\n';

const lockOf = (names: readonly string[]): string =>
  JSON.stringify({ version: 2, skills: Object.fromEntries(names.map((name) => [name, { sourceType: 'github' }])) });

const textAt = (ports: ReturnType<typeof memoryPorts>, path: string): unknown =>
  ports.fs.read(`${CWD}/${path}` as AbsolutePath);

describe('success cases', () => {
  describe('normalizeLineEndings', () => {
    it('folds CRLF in the skill folder skills@1.9.1 installs a lock key in', () => {
      // ARRANGE
      const ports = memoryPorts({
        files: {
          [`${CWD}/skills-lock.json`]: lockOf(['Deploy Helper']),
          [`${CWD}/.agents/skills/deploy-helper/SKILL.md`]: CRLF,
          [`${CWD}/.agents/skills/deploy-helper/sub/notes.md`]: CRLF,
        },
      });
      // ACT
      normalizeLineEndings(ports.fs, CWD, { skillsFolder: '.agents/skills' });
      // ASSERT
      expect(textAt(ports, '.agents/skills/deploy-helper/SKILL.md')).toEqual({ kind: 'text', text: 'one\ntwo\n' });
      expect(textAt(ports, '.agents/skills/deploy-helper/sub/notes.md')).toEqual({ kind: 'text', text: 'one\ntwo\n' });
    });
  });
});

describe('failure cases', () => {
  describe('normalizeLineEndings', () => {
    it('walks no folder when skills-lock.json is not JSON', () => {
      // ARRANGE
      const ports = memoryPorts({
        files: { [`${CWD}/skills-lock.json`]: '{', [`${CWD}/.agents/skills/x/SKILL.md`]: CRLF },
      });
      // ACT
      normalizeLineEndings(ports.fs, CWD, { skillsFolder: '.agents/skills' });
      // ASSERT
      expect(textAt(ports, '.agents/skills/x/SKILL.md')).toEqual({ kind: 'text', text: CRLF });
    });
  });
});

describe('edge cases', () => {
  describe('normalizeLineEndings', () => {
    it('leaves the paths skills@1.9.1 does not hash: metadata.json, .git and __pycache__', () => {
      // ARRANGE
      const excluded = ['metadata.json', '.git/config', '__pycache__/notes.txt', '__pypackages__/notes.txt'];
      const ports = memoryPorts({
        files: {
          [`${CWD}/skills-lock.json`]: lockOf(['x']),
          ...Object.fromEntries(excluded.map((path) => [`${CWD}/.agents/skills/x/${path}`, CRLF])),
        },
      });
      // ACT
      normalizeLineEndings(ports.fs, CWD, { skillsFolder: '.agents/skills' });
      // ASSERT
      for (const path of excluded)
        expect(textAt(ports, `.agents/skills/x/${path}`)).toEqual({ kind: 'text', text: CRLF });
    });
  });
});
