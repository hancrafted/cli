import { describe, expect, it } from 'vitest';

import { actionFor, isMarkdownFile, walksInto } from './corpus-entry.pure';

describe('success cases', () => {
  describe('corpus entry admission', () => {
    it('descends into an ordinary directory', () => {
      // ARRANGE
      const admitted = true;
      // ACT
      const actual = walksInto('docs');
      // ASSERT
      expect(actual).toBe(admitted);
    });

    it('admits a markdown file', () => {
      // ARRANGE
      const admitted = true;
      // ACT
      const actual = isMarkdownFile('notes.md');
      // ASSERT
      expect(actual).toBe(admitted);
    });

    it('admits a directory whose name merely looks like a markdown file', () => {
      // ARRANGE
      const admitted = true;
      // ACT
      const actual = walksInto('notes.md');
      // ASSERT
      expect(actual).toBe(admitted);
    });

    it('collects a markdown file', () => {
      // ARRANGE
      const collected = 'collect';
      // ACT
      const actual = actionFor('file', 'notes.md');
      // ASSERT
      expect(actual).toBe(collected);
    });

    it('descends into an ordinary directory', () => {
      // ARRANGE
      const descended = 'descend';
      // ACT
      const actual = actionFor('directory', 'docs');
      // ASSERT
      expect(actual).toBe(descended);
    });

    it('collects a symlink that resolves to a markdown file', () => {
      // ARRANGE
      const collected = 'collect';
      // ACT
      const actual = actionFor('file', 'CLAUDE.md');
      // ASSERT
      expect(actual).toBe(collected);
    });
  });
});

describe('failure cases', () => {
  describe('corpus entry admission', () => {
    it('refuses node_modules, which is the refusal no glob would have made', () => {
      // ARRANGE
      const refused = false;
      // ACT
      const actual = walksInto('node_modules');
      // ASSERT
      expect(actual).toBe(refused);
    });

    it('refuses .git', () => {
      // ARRANGE
      const refused = false;
      // ACT
      const actual = walksInto('.git');
      // ASSERT
      expect(actual).toBe(refused);
    });

    it('refuses a file that is not markdown', () => {
      // ARRANGE
      const refused = false;
      // ACT
      const actual = isMarkdownFile('notes.txt');
      // ASSERT
      expect(actual).toBe(refused);
    });

    it('never descends into a symlinked directory', () => {
      // ARRANGE
      const ignored = 'ignore';
      // ACT
      const actual = actionFor('linked-directory', 'docs');
      // ASSERT
      expect(actual).toBe(ignored);
    });

    it('ignores an entry that is neither a file nor a directory', () => {
      // ARRANGE
      const ignored = 'ignore';
      // ACT
      const actual = actionFor('other', 'a-socket');
      // ASSERT
      expect(actual).toBe(ignored);
    });
  });
});

describe('edge cases', () => {
  describe('corpus entry admission', () => {
    it('refuses every dot-directory, not only the two the spec names', () => {
      // ARRANGE
      const refused = false;
      // ACT
      const actual = walksInto('.claude');
      // ASSERT
      expect(actual).toBe(refused);
    });

    it('refuses a dotfile ending in .md, the way `*` refuses a leading dot', () => {
      // ARRANGE
      const refused = false;
      // ACT
      const actual = isMarkdownFile('.hidden.md');
      // ASSERT
      expect(actual).toBe(refused);
    });

    it('refuses a file named exactly .md', () => {
      // ARRANGE
      const refused = false;
      // ACT
      const actual = isMarkdownFile('.md');
      // ASSERT
      expect(actual).toBe(refused);
    });

    it('refuses an uppercase extension, where the platform matcher would admit it', () => {
      // ARRANGE
      const refused = false;
      // ACT
      const actual = isMarkdownFile('README.MD');
      // ASSERT
      expect(actual).toBe(refused);
    });

    it('refuses a name that only contains .md in the middle', () => {
      // ARRANGE
      const refused = false;
      // ACT
      const actual = isMarkdownFile('notes.md.txt');
      // ASSERT
      expect(actual).toBe(refused);
    });

    it('ignores node_modules as a directory action, not merely as a name', () => {
      // ARRANGE
      const ignored = 'ignore';
      // ACT
      const actual = actionFor('directory', 'node_modules');
      // ASSERT
      expect(actual).toBe(ignored);
    });
  });
});
