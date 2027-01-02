import { createConfig } from '@hancrafted/config';
import type { FsRead } from '@hancrafted/kernel';
import { VERIFY_SECTION } from '@hancrafted/verify';
import { describe, expect, it } from 'vitest';

const DEFAULTS = {
  gitHooks: { 'pre-commit': 'commit', 'pre-push': 'push' },
  requiredHooks: [],
  testBudgetMilliseconds: 3000,
  build: undefined,
  mutation: { minScorePercent: 60, timeBudgetSeconds: 300 },
  steps: {},
};
const STEP = 'command: sh, lane: docs, runsIn: [{ plan: all, phase: 1 }]';

async function verifyOf(verify: string | undefined) {
  const text = `verify: { ${verify} }`;
  const readAt = async (): Promise<FsRead> => (verify === undefined ? { kind: 'missing' } : { kind: 'text', text });
  const reading = await createConfig([VERIFY_SECTION]).read(undefined, readAt);
  return reading.kind === 'resolved'
    ? reading.value.verify
    : reading.lines.map((line) => line.replace('hancrafted.config.yaml:1: verify.', ''));
}

describe('success cases', () => {
  it('has a value for each setting when no config says otherwise', async () => {
    // ARRANGE
    const verify = undefined;
    // ACT
    const actual = await verifyOf(verify);
    // ASSERT
    expect(actual).toEqual(DEFAULTS);
  });

  it('changes only the settings that the project names', async () => {
    // ARRANGE
    const verify = 'testBudgetMilliseconds: 10, mutation: { minScorePercent: 100 }, build: { script: make }';
    // ACT
    const actual = await verifyOf(verify);
    // ASSERT
    expect(actual).toEqual({
      ...DEFAULTS,
      testBudgetMilliseconds: 10,
      mutation: { minScorePercent: 100, timeBudgetSeconds: 300 },
      build: { script: 'make', inputFiles: [] },
    });
  });

  it('reads a step with every key, and fills the keys that a step may leave out', async () => {
    // ARRANGE
    const full = `{ command: sh, args: [a], lane: always, outputFiles: [dist/app], showOutput: true,
      runsIn: [{ plan: push, phase: 2, args: [b] }] }`;
    // ACT
    const actual = await verifyOf(`steps: { full: ${full}, short: { ${STEP} } }`);
    // ASSERT
    expect(actual).toMatchObject({
      steps: {
        full: {
          command: 'sh',
          args: ['a'],
          lane: 'always',
          outputFiles: ['dist/app'],
          showOutput: true,
          runsIn: [{ plan: 'push', phase: 2, args: ['b'] }],
        },
        short: {
          command: 'sh',
          args: [],
          lane: 'docs',
          outputFiles: [],
          showOutput: false,
          runsIn: [{ plan: 'all', phase: 1 }],
        },
      },
    });
  });
});

describe('failure cases', () => {
  it.each([
    ['plans: {}', /^plans is no key; known here: build, gitHooks, mutation, steps, testBudgetMilliseconds$/],
    ['gitHooks: { pre-push: links }', /^gitHooks\.pre-push must be one of quick, .*, acceptance, or false$/],
    ['gitHooks: { pre-push: true }', /^gitHooks\.pre-push must be one of /],
    ['gitHooks: { commit-msg: quick }', /^gitHooks\.commit-msg is no key; known here: pre-commit, pre-push$/],
    ['testBudgetMilliseconds: 0', /^testBudgetMilliseconds must be a number from 1$/],
    ['mutation: { minScorePercent: 150 }', /^mutation\.minScorePercent must be a number from 1 to 100$/],
    ['mutation: { timeBudgetSeconds: "60" }', /^mutation\.timeBudgetSeconds must be a number from 1$/],
    ['build: { inputFiles: [] }', /^build\.script must be text$/],
    ['build: { script: "" }', /^build\.script must be the name of a script in package\.json/],
    ['steps: []', /^steps must be a map of keys$/],
  ])('refuses %s', async (verify, expected) => {
    // ARRANGE
    const expectedLines = [expect.stringMatching(expected)];
    // ACT
    const actual = await verifyOf(verify);
    // ASSERT
    expect(actual).toEqual(expectedLines);
  });

  it.each([
    ['lane: docs, runsIn: [{ plan: all, phase: 1 }]', /^command must be text$/],
    ['command: "", lane: docs, runsIn: [{ plan: all, phase: 1 }]', /^command must be the name of a program/],
    [
      'command: sh, runsIn: [{ plan: all, phase: 1 }]',
      /^lane must be one of always, docs, code, slow, build, mutation$/,
    ],
    ['command: sh, lane: docs', /^runsIn must be a list$/],
    [
      'command: sh, lane: docs, runsIn: []',
      /^runsIn must name at least one plan, .*; delete a step that must not run$/,
    ],
    ['command: sh, lane: docs, runsIn: [{ plan: al, phase: 1 }]', /^runsIn\[0\]\.plan must be one of quick, /],
    ['command: sh, lane: docs, runsIn: [{ plan: all }]', /^runsIn\[0\]\.phase must be a whole number from 1$/],
    [
      'command: sh, lane: docs, runsIn: [{ plan: all, phase: 0 }]',
      /^runsIn\[0\]\.phase must be a whole number from 1$/,
    ],
    ['command: sh, lane: docs, runsIn: [{ plan: all, phase: 1.5 }]', /^runsIn\[0\]\.phase must be a whole number /],
    ['command: sh, lane: docs, runsIn: [{ plan: all, phase: 1, arg: [] }]', /^runsIn\[0\]\.arg is no key/],
    [`${STEP}, advisory: true`, /^advisory is no key/],
    [`${STEP}, outputFiles: [""]`, /^outputFiles\[0\] must be the path of a file/],
    [`${STEP}, outputFiles: [/tmp/app]`, /^outputFiles\[0\] "\/tmp\/app" is absolute/],
    [`${STEP}, outputFiles: ['C:\\app']`, /^outputFiles\[0\] .* is absolute/],
    [`${STEP}, outputFiles: [dist/../../app]`, /^outputFiles\[0\] .* leaves the project through \.\./],
    [`${STEP}, outputFiles: [dist/]`, /^outputFiles\[0\] "dist\/" is a folder; name each file$/],
  ])('refuses a step with %s', async (step, expected) => {
    // ARRANGE
    const verify = `steps: { own: { ${step} } }`;
    // ACT
    const actual = await verifyOf(verify);
    // ASSERT
    expect(actual).toEqual([expect.stringMatching(new RegExp(expected.source.replace('^', '^steps\\.own\\.')))]);
  });
});

describe('edge cases', () => {
  it('asks only for the hooks that the project names and gives a plan', async () => {
    // ARRANGE
    const settings = ['gitHooks: { pre-push: push }', 'gitHooks: { pre-commit: false, pre-push: all }', 'gitHooks: {}'];
    // ACT
    const actual = await Promise.all(settings.map(verifyOf));
    // ASSERT
    expect(actual).toEqual([
      { ...DEFAULTS, requiredHooks: ['pre-push'] },
      { ...DEFAULTS, gitHooks: { 'pre-commit': false, 'pre-push': 'all' }, requiredHooks: ['pre-push'] },
      DEFAULTS,
    ]);
  });
});
