/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext } from '../rule-context.testing';
import ruleSet from './ARCH-016-what-a-skill-must-look-like.rules';

const DRAW = 'skills/draw/SKILL.md';
const DEEP = 'skills/principles/principle-one/SKILL.md';
const IN_A_PACKAGE = 'packages/pool/skills/drain/SKILL.md';
const REFERENCE = 'skills/draw/references/colours.md';

async function violationsOf(rule: keyof typeof ruleSet.rules, files: Record<string, string>) {
  const { ctx, violations } = fakeRuleContext(files);
  await ruleSet.rules[rule].check(ctx);
  return violations.map(({ file }) => file);
}

const stateful = (...steps: string[]): string =>
  `---\nname: draw\nmetadata:\n  state: stateful\n---\n\nContext protocol, identical everywhere:\n\n${steps
    .map((step, index) => `${index + 1}. ${step}\n`)
    .join('')}\nMore.\n`;

describe('success cases', () => {
  it('passes a skill of exactly 500 lines and one of exactly 5,000 tokens', async () => {
    // ARRANGE
    const files = { [DRAW]: 'a\n'.repeat(500), [DEEP]: 'a'.repeat(20_000) };
    // ACT
    const actual = await violationsOf('skill-size-budget', files);
    // ASSERT
    expect(actual).toEqual([]);
  });

  it.each(['[c](references/colours.md)', '[c](./references/colours.md#red "Red")'])(
    'passes a reference that SKILL.md links as %s',
    async (link) => {
      // ARRANGE
      const files = { [DRAW]: link, [REFERENCE]: '' };
      // ACT
      const actual = await violationsOf('skill-links-references', files);
      // ASSERT
      expect(actual).toEqual([]);
    },
  );

  it('passes stateful skills with the same protocol and a stateless one without', async () => {
    // ARRANGE
    const files = {
      [DRAW]: stateful('Read.', 'Write.'),
      [DEEP]: stateful('Read.', 'Write.'),
      'skills/x/SKILL.md': '# X',
    };
    // ACT
    const actual = await violationsOf('skill-context-protocol', files);
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it('fails a skill with one line or one token too many, also in a package', async () => {
    // ARRANGE
    const files = { [IN_A_PACKAGE]: 'a\n'.repeat(501), [DRAW]: 'a\n'.repeat(501), [DEEP]: 'a'.repeat(20_001) };
    // ACT
    const actual = await violationsOf('skill-size-budget', files);
    // ASSERT
    expect(actual).toEqual([IN_A_PACKAGE, DRAW, DEEP]);
  });

  it.each([
    [
      'only another reference links',
      { [DRAW]: '[o](references/other.md)', 'skills/draw/references/other.md': '[c](colours.md)' },
    ],
    ['only a code block links', { [DRAW]: '```\n[c](references/colours.md)\n```\n' }],
    ['nothing links', { [DRAW]: 'references/colours.md' }],
  ])('fails a reference that %s', async (_name, others) => {
    // ARRANGE
    const files = { ...others, [REFERENCE]: '' };
    // ACT
    const actual = await violationsOf('skill-links-references', files);
    // ASSERT
    expect(actual).toEqual([REFERENCE]);
  });

  it('fails a stateful skill whose protocol differs or is missing', async () => {
    // ARRANGE
    const files = {
      'skills/a/SKILL.md': stateful('Read.', 'Write.'),
      'skills/b/SKILL.md': stateful('Read.'),
      'skills/c/SKILL.md': '---\nmetadata:\n  state: "stateful"\n---\n',
      'skills/d/SKILL.md': stateful('Read.', 'Write.\n   Unless it is late.'),
    };
    // ACT
    const actual = await violationsOf('skill-context-protocol', files);
    // ASSERT
    expect(actual).toEqual(['skills/b/SKILL.md', 'skills/c/SKILL.md', 'skills/d/SKILL.md']);
  });
});

describe('edge cases', () => {
  it('fails a reference that is not Markdown and that nothing links', async () => {
    // ARRANGE
    const files = {
      [DRAW]: '# Draw',
      'skills/draw/references/colours.yaml': '',
      'skills/draw/references/.DS_Store': '',
    };
    // ACT
    const actual = await violationsOf('skill-links-references', files);
    // ASSERT
    expect(actual).toEqual(['skills/draw/references/colours.yaml']);
  });

  it.each(['- Unless it is late.', 'Unless it is late.'])(
    'fails a protocol with the line %j below it',
    async (line) => {
      // ARRANGE
      const files = {
        'skills/a/SKILL.md': stateful('Read.', 'Write.'),
        'skills/b/SKILL.md': stateful('Read.', 'Write.'),
        'skills/c/SKILL.md': stateful('Read.', `Write.\n${line}`),
      };
      // ACT
      const actual = await violationsOf('skill-context-protocol', files);
      // ASSERT
      expect(actual).toEqual(['skills/c/SKILL.md']);
    },
  );

  it('fails a single stateful skill without a protocol', async () => {
    // ARRANGE
    const files = { [DRAW]: '---\nmetadata:\n  state: stateful\n---\n' };
    // ACT
    const actual = await violationsOf('skill-context-protocol', files);
    // ASSERT
    expect(actual).toEqual([DRAW]);
  });
});
