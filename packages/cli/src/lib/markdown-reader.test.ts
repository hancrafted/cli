import { memoryPorts } from '@hancrafted/host/testing';
import type { AbsolutePath } from '@hancrafted/kernel';
import { describe, expect, it } from 'vitest';

import { SECTIONS } from './compose.impure.ts';
import { markdownReader } from './markdown-reader.impure.ts';

const cwd = '/project' as AbsolutePath;
const OLD = 'markdown-harness.config.yaml';
const NEW = 'hancrafted.config.yaml';
const OLD_RULES = 'frontmatter: { rules: [{ ruleId: page, intent: A page, fileNames: [a.md] }] }\n';

const readerOf = (files: Readonly<Record<string, string>>) => markdownReader(memoryPorts({ files }).fs, cwd, SECTIONS);

describe('success cases', () => {
  it('finds the config of a folder, and the old one only where there is no new one', () => {
    // ARRANGE
    const reader = readerOf({
      [`/project/skills/a/${NEW}`]: '',
      [`/project/skills/a/${OLD}`]: '',
      [`/project/skills/b/${OLD}`]: '',
      '/project/skills/c/SKILL.md': '',
    });
    // ACT
    const actual = ['skills/a', '/project/skills/b', 'skills/c'].map(reader.fileIn);
    // ASSERT
    expect(actual).toEqual([NEW, OLD, undefined]);
  });

  it('reads the new form and the old form', async () => {
    // ARRANGE
    const reader = readerOf({
      [`/project/${NEW}`]: `markdown: { ${OLD_RULES.trim()} }`,
      [`/project/${OLD}`]: OLD_RULES,
    });
    // ACT
    const actual = await Promise.all([NEW, OLD].map(reader.read));
    // ASSERT
    expect(actual.map(({ file, settings, faults }) => [file, settings !== undefined, faults])).toEqual([
      [NEW, true, []],
      [OLD, true, []],
    ]);
  });
});

describe('failure cases', () => {
  it('says each fault of the new file in a line, and keeps an old file silent', async () => {
    // ARRANGE
    const broken = 'frontmatter: { rules: 3 }';
    const reader = readerOf({ [`/project/${NEW}`]: `markdown: { ${broken} }`, [`/project/${OLD}`]: broken });
    const faults = [{ code: 'CONFIG_INVALID_VALUE', location: 'markdown.frontmatter.rules' }];
    // ACT
    const actual = await Promise.all([NEW, OLD].map(reader.read));
    // ASSERT
    expect(actual).toEqual([
      {
        file: NEW,
        faults,
        lines: [expect.stringMatching(/^hancrafted\.config\.yaml:1: markdown\.frontmatter\.rules /)],
      },
      { file: OLD, faults, lines: [] },
    ]);
  });
});

describe('edge cases', () => {
  it('reads an old config only under its own name, and only when it is there', async () => {
    // ARRANGE
    const reader = readerOf({ '/project/old.yaml': OLD_RULES });
    // ACT
    const actual = await Promise.all([reader.readOldOf('old.yaml'), reader.readOldOf(undefined)]);
    // ASSERT
    expect(actual).toEqual([undefined, undefined]);
  });
});
