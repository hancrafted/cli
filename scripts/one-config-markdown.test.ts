import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { newMarkdownAnswer } from './one-config/markdown-answer.ts';
import { isOldMarkdownConfig, newMarkdownConfig } from './one-config/markdown-config.ts';

const OLD = `# The rules of the shop.
frontmatter:
  assess: { stale: Ask first. } # said once
  rules:
    - ruleId: notes
      excludeFiles: [{ folders: [docs/] }]
      assess:
        stale: Check it.
      unknownKeys: forbidden

body-structure:
  rules:
    - { types: [note], undefinedHeadings: forbid, headings: [{ allowed: [{ title: A }] }] }
indexes:
  descriptionSource: README.md
  directories:
    docs/:
`;

const NEW = `# The rules of the shop.
markdown:
  frontmatter:
    staleInstruction: Ask first. # said once
    rules:
      - ruleId: notes
        exclude: [{ folders: [docs/] }]
        staleInstruction: Check it.
        unknownFields: forbidden

  bodyStructure:
    rules:
      - { documentTypes: [note], unknownHeadings: forbidden, headings: [{ allowed: [{ value: A }] }] }
  indexes:
    descriptionFile: README.md
    folders:
      docs/:
`;

const SEEDED_SKILL_CONFIG =
  'packages/init/acceptance/cases/render/success/renders/output/rendered/target/skills/example/markdown-harness.config.yaml';
const SAMPLE_SKILL_CONFIG = 'packages/evals/evals/harness/testing/skills/sample-skill/hancrafted.config.yaml';

const answerWith = (fault: object, config: string): string =>
  JSON.stringify({ config, result: { faults: [fault] } }, null, 2);

describe('success cases', () => {
  it('moves an old config below markdown, renames its keys and keeps its comments', () => {
    // ARRANGE
    const expected = NEW;
    // ACT
    const actual = newMarkdownConfig(OLD);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('turns the config that init seeds for a skill into the one that the sample skill ships', () => {
    // ARRANGE
    const seeded = readFileSync(SEEDED_SKILL_CONFIG, 'utf8');
    const shipped = readFileSync(SAMPLE_SKILL_CONFIG, 'utf8');
    // ACT
    const actual = newMarkdownConfig(seeded);
    // ASSERT
    expect(actual).toBe(shipped);
  });

  it('gives a fault in an answer its new key and the new file name', () => {
    // ARRANGE
    const code = 'CONFIG_INVALID_VALUE';
    const old = answerWith(
      { code, location: 'body-structure.rules[0].undefinedHeadings' },
      'markdown-harness.config.yaml',
    );
    const expected = answerWith(
      { code, location: 'markdown.bodyStructure.rules[0].unknownHeadings' },
      'hancrafted.config.yaml',
    );
    // ACT
    const actual = newMarkdownAnswer(old);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it('refuses an assess block that it cannot translate', () => {
    // ARRANGE
    const config = 'frontmatter: { assess: { stale: a, other: b } }';
    // ACT
    const translate = () => newMarkdownConfig(config);
    // ASSERT
    expect(translate).toThrow('no translation for assess at offset');
  });
});

describe('edge cases', () => {
  it('renames the keys in each of several answers, and leaves the text between them', () => {
    // ARRANGE
    const old = '> first\n{\n  "unknownKeys": []\n}\n> second\n{\n  "itemMaxLength": 3\n}\n';
    const expected = '> first\n{\n  "unknownFields": []\n}\n> second\n{\n  "maxItemLength": 3\n}\n';
    // ACT
    const actual = newMarkdownAnswer(old);
    // ASSERT
    expect(actual).toBe(expected);
  });

  it('leaves the location of a fault that is already below markdown', () => {
    // ARRANGE
    const answer = answerWith(
      { code: 'CONFIG_UNRECOGNISED_KEY', location: 'markdown.frontmatter.rules[0].excludeFiles' },
      'hancrafted.config.yaml',
    );
    // ACT
    const actual = newMarkdownAnswer(answer);
    // ASSERT
    expect(actual).toBe(answer);
  });

  it('takes only a file whose every top-level key is an old section as an old config', () => {
    // ARRANGE
    const texts = [OLD, NEW, 'frontmatter: {}\nproject: {}', ''];
    // ACT
    const actual = texts.map(isOldMarkdownConfig);
    // ASSERT
    expect(actual).toEqual([true, false, false, false]);
  });

  it('keeps a broken config as it is', () => {
    // ARRANGE
    const broken = 'frontmatter: [';
    // ACT
    const actual = newMarkdownConfig(broken);
    // ASSERT
    expect(actual).toBe(broken);
  });
});
