import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { SECTIONS } from './compose.impure.ts';
import { markdownReader } from './markdown-reader.impure.ts';

const cwd = '/project' as AbsolutePath;
const NEW = 'hancrafted.config.yaml';
const RULES = 'frontmatter: { rules: [{ ruleId: page, intent: A page, fileNames: [a.md] }] }';

const readerOf = (files: Readonly<Record<string, string>>) => markdownReader(memoryPorts({ files }).fs, cwd, SECTIONS);

describe('success cases', () => {
  it('finds the config of a folder', () => {
    // ARRANGE
    const reader = readerOf({ [`/project/skills/a/${NEW}`]: '', '/project/skills/b/SKILL.md': '' });
    // ACT
    const actual = ['skills/a', '/project/skills/a', 'skills/b'].map(reader.fileIn);
    // ASSERT
    expect(actual).toEqual([NEW, NEW, undefined]);
  });

  it('reads the section markdown of the file that it is given', async () => {
    // ARRANGE
    const reader = readerOf({ '/project/rules.yaml': `markdown: { ${RULES} }` });
    // ACT
    const actual = await reader.read('rules.yaml');
    // ASSERT
    expect([actual.file, actual.settings !== undefined, actual.faults]).toEqual(['rules.yaml', true, []]);
  });
});

describe('failure cases', () => {
  it('says each fault in a line', async () => {
    // ARRANGE
    const reader = readerOf({ [`/project/${NEW}`]: 'markdown: { frontmatter: { rules: 3 } }' });
    // ACT
    const actual = await reader.read(NEW);
    // ASSERT
    expect(actual).toEqual({
      file: NEW,
      faults: [{ code: 'CONFIG_INVALID_VALUE', location: 'markdown.frontmatter.rules' }],
      lines: [expect.stringMatching(/^hancrafted\.config\.yaml:1: markdown\.frontmatter\.rules /)],
    });
  });

  it('refuses a file with the rules outside the section markdown', async () => {
    // ARRANGE
    const reader = readerOf({ '/project/old.yaml': RULES });
    // ACT
    const actual = await reader.read('old.yaml');
    // ASSERT
    expect(actual.lines).toEqual([expect.stringMatching(/^old\.yaml:1: frontmatter is no key/)]);
  });
});

describe('edge cases', () => {
  it('takes a folder with the name of the config for no config', () => {
    // ARRANGE
    const reader = readerOf({ [`/project/skills/a/${NEW}/page.md`]: '' });
    // ACT
    const actual = reader.fileIn('skills/a');
    // ASSERT
    expect(actual).toBeUndefined();
  });
});
