import { describe, expect, it } from 'vitest';

import { pluginSkillNames } from './plugins.pure.ts';

const manifest = JSON.stringify({
  version: 2,
  plugins: {
    'pstack@pstack-claude': [{ scope: 'user', installPath: '/cache/pstack/0.9.178' }],
    'archgate@archgate': [{ scope: 'project', installPath: '/cache/archgate/1.0.0' }],
  },
});
const folders: Record<string, string[]> = {
  '/cache/pstack/0.9.178': ['tdd', 'unslop'],
  '/cache/archgate/1.0.0': ['reviewer'],
};
const listSkills = (installPath: string): string[] => folders[installPath] ?? [];

describe('success cases', () => {
  describe('pluginSkillNames', () => {
    it('names every skill of every installed plugin as plugin:skill', () => {
      // ARRANGE
      const expected = ['archgate:reviewer', 'pstack:tdd', 'pstack:unslop'];
      // ACT
      const names = pluginSkillNames(manifest, listSkills);
      // ASSERT
      expect(names).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('pluginSkillNames', () => {
    it('names nothing when the manifest is missing or not valid JSON', () => {
      // ARRANGE
      const inputs = [null, '{not json'];
      const expected = [[], []];
      // ACT
      const names = inputs.map((input) => pluginSkillNames(input, listSkills));
      // ASSERT
      expect(names).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('pluginSkillNames', () => {
    it('skips entries without an install path and names a skill once across installs', () => {
      // ARRANGE
      const twice = JSON.stringify({
        plugins: {
          'pstack@a': [{ installPath: '/cache/pstack/0.9.178' }, { scope: 'project' }],
          'pstack@b': [{ installPath: '/cache/pstack/0.9.178' }],
        },
      });
      const expected = ['pstack:tdd', 'pstack:unslop'];
      // ACT
      const names = pluginSkillNames(twice, listSkills);
      // ASSERT
      expect(names).toEqual(expected);
    });
  });
});
