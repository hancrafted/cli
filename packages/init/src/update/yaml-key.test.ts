import { describe, expect, it } from 'vitest';

import { withoutYamlKey } from './yaml-key.pure.ts';

const CONFIG = `# ours
hancraftedVersion: '0.3.0'
project:
  baseBranch: main

init:
  integrations:
    - archgate
    - oxlint
  # the rules
  lintRules:
  - complexity
verify:
  gitHooks: {}
`;

describe('success cases', () => {
  it.each([
    ['a key of the top level', '/hancraftedVersion', CONFIG.replace("hancraftedVersion: '0.3.0'\n", '')],
    ['a nested list', '/init/integrations', CONFIG.replace('  integrations:\n    - archgate\n    - oxlint\n', '')],
    ['a list on the level of its key', '/init/lintRules', CONFIG.replace('  lintRules:\n  - complexity\n', '')],
    ['a nested value on one line', '/verify/gitHooks', CONFIG.replace('  gitHooks: {}\n', '')],
  ])('removes %s and nothing else', (_name, pointer, expected) => {
    // ARRANGE
    const text = CONFIG;
    // ACT
    const actual = withoutYamlKey(text, pointer);
    // ASSERT
    expect(actual).toBe(expected);
  });
});

describe('failure cases', () => {
  it.each([
    ['a missing section', '/evals/suiteFolders'],
    ['a missing key of a present section', '/init/ciBinary'],
    ['a key that only another section has', '/project/integrations'],
  ])('leaves the text as it is for %s', (_name, pointer) => {
    // ARRANGE
    const text = CONFIG;
    // ACT
    const actual = withoutYamlKey(text, pointer);
    // ASSERT
    expect(actual).toBe(text);
  });
});

describe('edge cases', () => {
  it('leaves a section in flow style as it is', () => {
    // ARRANGE
    const text = 'init: { integrations: [archgate] }\n';
    // ACT
    const actual = withoutYamlKey(text, '/init/integrations');
    // ASSERT
    expect(actual).toBe(text);
  });
});
