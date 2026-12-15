import { describe, expect, it } from 'vitest';
import { layeredLinks } from './update-e2e-previous.ts';

const roots = { installed: '/repo', previous: '/old' };

describe('success cases', () => {
  describe('layeredLinks', () => {
    it('links each installed package and points every workspace at the previous tree', () => {
      // ARRANGE
      const installed = ['yaml', '@hancrafted'];
      const workspaces = ['kernel', 'init'];
      // ACT
      const links = layeredLinks(installed, workspaces, roots);
      // ASSERT
      expect([...links]).toEqual([
        ['yaml', '/repo/node_modules/yaml'],
        ['@hancrafted/kernel', '/old/packages/kernel'],
        ['@hancrafted/init', '/old/packages/init'],
      ]);
    });
  });
});

describe('failure cases', () => {
  describe('layeredLinks', () => {
    it('never links the current checkout workspaces', () => {
      // ARRANGE
      const installed = ['@hancrafted'];
      // ACT
      const links = layeredLinks(installed, [], roots);
      // ASSERT
      expect(links.size).toBe(0);
    });
  });
});

describe('edge cases', () => {
  describe('layeredLinks', () => {
    it('links nothing when nothing is installed', () => {
      // ARRANGE
      const none: string[] = [];
      // ACT
      const links = layeredLinks(none, none, roots);
      // ASSERT
      expect(links.size).toBe(0);
    });
  });
});
