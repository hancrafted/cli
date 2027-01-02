/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext, type Reported } from '../rule-context.testing';
import ruleSet from './EVL-003-fixture-claims.rules';

const caseFixture = ruleSet.rules['case-fixture'];
const coverage = ruleSet.rules['fixture-coverage'];
const EVAL = 'packages/evals/evals/skills/refine';
const SMOKE = 'evals/harness/smoke';
const SESSION = '.scratch/refine/2026-12-11-show-words';
const CLEAN = '';

type Index = Record<string, { cases: string[]; claims: unknown[] }>;

const messagesOf = (violations: Reported[]): string => violations.map((v) => v.message).join('\n');

const suite = (folder: string, cases: Record<string, string | undefined>) => ({
  [`${folder}/cases/spec/spec.json`]: JSON.stringify(
    Object.entries(cases).map(([id, fixture]) => ({
      vars: fixture === undefined ? {} : { fixture },
      metadata: { id },
    })),
  ),
});

const content = (input: string, text: string) => ({ kind: 'content', inputs: [input], text });

const baseIndex = (): Index => ({
  'spec-nfrs-missing': {
    cases: ['SPC01'],
    claims: [
      content(`${SESSION}/explore.md`, '**Q5** Check for line 4'),
      {
        kind: 'comparison',
        sides: { 'spec-nfrs-missing': `${SESSION}/intent.md`, 'spec-nfrs-stated': `${SESSION}/intent.md` },
        text: 'Security:',
        heldBy: 'spec-nfrs-stated',
      },
      {
        kind: 'derived',
        check: 'scripts/phase.sh',
        args: [SESSION],
        inputs: [`${SESSION}/explore.md`],
        expect: { exit: 0, line: 'Phase: explore' },
      },
      { kind: 'absence', path: `${SESSION}/spec.md` },
    ],
  },
  'spec-nfrs-stated': { cases: ['SPC02'], claims: [content(`${SESSION}/intent.md`, 'Security:')] },
});

const tree = (folder: string, index: unknown, extra: Record<string, string> = {}): Record<string, string> => ({
  ...suite(folder, { SPC01: 'spec-nfrs-missing', SPC02: 'spec-nfrs-stated', SPC03: undefined }),
  [`${folder}/fixtures/fixtures.json`]: JSON.stringify(index),
  [`${folder}/fixtures/spec-nfrs-missing/${SESSION}/explore.md`]: '- **Q5** Check for line 4',
  [`${folder}/fixtures/spec-nfrs-missing/${SESSION}/intent.md`]: '4. Listed words',
  [`${folder}/fixtures/spec-nfrs-stated/${SESSION}/intent.md`]: 'Security: none',
  ...extra,
});

async function run(rule: typeof caseFixture, files: Record<string, string>): Promise<string> {
  const { ctx, violations } = fakeRuleContext(files);
  await rule.check(ctx);
  return messagesOf(violations);
}

const both = async (files: Record<string, string>): Promise<string> =>
  [await run(caseFixture, files), await run(coverage, files)].join('');

describe('success cases', () => {
  it.each([EVAL, SMOKE, 'evals/skills/refine'])('passes a fully indexed and claimed eval at %s', async (folder) => {
    // ARRANGE
    const files = tree(folder, baseIndex());
    // ACT
    const messages = await both(files);
    // ASSERT
    expect(messages).toBe(CLEAN);
  });

  it('passes an eval with no fixtures whose cases select none', async () => {
    // ARRANGE
    const files = suite(EVAL, { SPC01: undefined });
    // ACT
    const messages = await both(files);
    // ASSERT
    expect(messages).toBe(CLEAN);
  });

  it('passes two cases that share one fixture', async () => {
    // ARRANGE
    const index = baseIndex();
    index['spec-nfrs-stated'].cases.push('SPC03');
    const shared = suite(EVAL, { SPC01: 'spec-nfrs-missing', SPC02: 'spec-nfrs-stated', SPC03: 'spec-nfrs-stated' });
    const files = { ...tree(EVAL, index), ...shared };
    // ACT
    const messages = await run(caseFixture, files);
    // ASSERT
    expect(messages).toBe(CLEAN);
  });
});

describe('failure cases', () => {
  it.each([
    ['fresh', 'uses a reserved name (EVL-003 [case-fixture])'],
    ['missing', 'is not named <subject>-<state> (EVL-003 [case-fixture])'],
  ])('fails the fixture name %s', async (name, expected) => {
    // ARRANGE
    const files = tree(EVAL, baseIndex(), { [`${EVAL}/fixtures/${name}/NOTE.md`]: 'x' });
    // ACT
    const messages = await run(caseFixture, files);
    // ASSERT
    expect(messages).toContain(expected);
  });

  it('fails fixtures with no fixtures.json', async () => {
    // ARRANGE
    const files = tree(EVAL, baseIndex());
    delete files[`${EVAL}/fixtures/fixtures.json`];
    const expected = 'fixtures.json is missing or not an object keyed by fixture name';
    // ACT
    const messages = await run(caseFixture, files);
    // ASSERT
    expect(messages).toContain(expected);
  });

  it('fails a swap of two existing fixtures between cases', async () => {
    // ARRANGE
    const swapped = suite(EVAL, { SPC01: 'spec-nfrs-stated', SPC02: 'spec-nfrs-missing' });
    const files = { ...tree(EVAL, baseIndex()), ...swapped };
    const unlisted = 'case SPC01 is not listed exactly once by record spec-nfrs-stated';
    const unselected = 'record spec-nfrs-missing lists case SPC01, which does not select it';
    // ACT
    const messages = await run(caseFixture, files);
    // ASSERT
    expect(messages).toContain(unlisted);
    expect(messages).toContain(unselected);
  });

  it.each([
    ['an unknown case', (index: Index) => index['spec-nfrs-missing'].cases.push('SPC99'), 'lists unknown case SPC99'],
    [
      'a duplicate case',
      (index: Index) => index['spec-nfrs-missing'].cases.push('SPC01'),
      'SPC01 is not listed exactly once',
    ],
    ['an empty claim list', (index: Index) => index['spec-nfrs-stated'].claims.pop(), 'lists no claim'],
    ['an empty case list', (index: Index) => index['spec-nfrs-stated'].cases.pop(), 'lists no case'],
  ])('fails %s in a record', async (_label, mutate, expected) => {
    // ARRANGE
    const index = baseIndex();
    mutate(index);
    // ACT
    const messages = await run(caseFixture, tree(EVAL, index));
    // ASSERT
    expect(messages).toContain(expected);
  });

  it('fails a fixture with no record and a case that selects a fixture that does not exist', async () => {
    // ARRANGE
    const index: Partial<Index> = baseIndex();
    delete index['spec-nfrs-stated'];
    const files = { ...tree(EVAL, index), ...suite(EVAL, { SPC01: 'spec-nfrs-missing', SPC02: 'note-absent' }) };
    const unindexed = 'fixture spec-nfrs-stated has no record';
    const missing = 'case SPC02 selects "note-absent", which is no fixture';
    // ACT
    const messages = await run(caseFixture, files);
    // ASSERT
    expect(messages).toContain(unindexed);
    expect(messages).toContain(missing);
  });

  it('fails a hidden file that no claim names', async () => {
    // ARRANGE
    const files = tree(EVAL, baseIndex(), { [`${EVAL}/fixtures/spec-nfrs-stated/.github/ci.yml`]: 'x' });
    const expected = 'spec-nfrs-stated/.github/ci.yml is an input to no claim (EVL-003 [fixture-coverage])';
    // ACT
    const messages = await run(coverage, files);
    // ASSERT
    expect(messages).toContain(expected);
  });

  it.each([
    ['a folder', '.scratch', 'is a folder'],
    ['a wildcard', '.scratch/**', 'is a wildcard'],
    ['a missing file', 'NOTE.md', 'is missing'],
    ['an escape', '../spec-nfrs-missing/x', 'leaves its fixture'],
  ])('fails %s as a claim input', async (_label, input, expected) => {
    // ARRANGE
    const index = baseIndex();
    index['spec-nfrs-stated'].claims.push(content(input, 'x'));
    // ACT
    const messages = await run(coverage, tree(EVAL, index));
    // ASSERT
    expect(messages).toContain(expected);
  });

  it('fails an absence claim of a present file, and never counts it as coverage', async () => {
    // ARRANGE
    const index = baseIndex();
    index['spec-nfrs-stated'].claims = [{ kind: 'absence', path: `${SESSION}/intent.md` }];
    const present = `path ${SESSION}/intent.md exists`;
    const uncovered = `spec-nfrs-stated/${SESSION}/intent.md is an input to no claim`;
    // ACT
    const messages = await run(coverage, tree(EVAL, index));
    // ASSERT
    expect(messages).toContain(present);
    expect(messages).toContain(uncovered);
  });

  const stated = `${SESSION}/intent.md`;
  it('does not count an unrelated phase check as coverage of intent text', async () => {
    // ARRANGE
    const index = baseIndex();
    index['spec-nfrs-stated'].claims = [
      {
        kind: 'derived',
        check: 'scripts/phase.sh',
        args: [SESSION],
        inputs: [stated],
        expect: { exit: 0, line: 'Phase: explore' },
      },
    ];
    const expected = `spec-nfrs-stated/${stated} is an input to no claim`;
    // ACT
    const messages = await run(coverage, tree(EVAL, index));
    // ASSERT
    expect(messages).toContain(expected);
  });

  it.each([
    [{ kind: 'absence', path: `./${stated}` }, 'not canonical'],
    [{ kind: 'absence', path: `${SESSION}//intent.md` }, 'not canonical'],
    [{ kind: 'absence', path: `${SESSION}\\intent.md` }, 'not canonical'],
    [{ kind: 'guess', inputs: [stated] }, 'has no known kind'],
    [{ kind: 'content', inputs: [stated] }, 'names no text'],
    [{ kind: 'derived', check: 'scripts/rm.sh', inputs: [stated], expect: { exit: 0 } }, 'names no supported check'],
    [{ kind: 'derived', check: 'scripts/phase.sh', inputs: [stated] }, 'expects no exit code'],
    [
      { kind: 'comparison', sides: { 'spec-nfrs-stated': stated }, text: 'x', heldBy: 'spec-nfrs-stated' },
      'must name spec-nfrs-stated and one other fixture in sides',
    ],
    [
      {
        kind: 'comparison',
        sides: { 'spec-nfrs-stated': stated, 'other-skill': 'x.md' },
        text: 'x',
        heldBy: 'spec-nfrs-stated',
      },
      'side other-skill is no fixture of this eval',
    ],
    [
      {
        kind: 'comparison',
        sides: { 'spec-nfrs-stated': stated, 'spec-nfrs-missing': stated },
        text: 'x',
        heldBy: 'nobody',
      },
      'heldBy names neither side',
    ],
  ])('fails the malformed claim %j', async (claim, expected) => {
    // ARRANGE
    const index = baseIndex();
    index['spec-nfrs-stated'].claims.push(claim);
    // ACT
    const messages = await run(coverage, tree(EVAL, index));
    // ASSERT
    expect(messages).toContain(expected);
  });
});

describe('edge cases', () => {
  it('ignores a case file under proof/', async () => {
    // ARRANGE
    const proof = JSON.stringify([{ vars: { fixture: 'nowhere' }, metadata: { id: 'P1' } }]);
    const files = tree(EVAL, baseIndex(), { [`${EVAL}/cases/spec/proof/proof.json`]: proof });
    // ACT
    const messages = await run(caseFixture, files);
    // ASSERT
    expect(messages).toBe(CLEAN);
  });

  it.each([EVAL, 'evals/skills/refine', SMOKE])(
    'assigns a nested evals path inside %s to the outer fixture',
    async (folder) => {
      // ARRANGE
      const nested = `${folder}/fixtures/spec-nfrs-stated/evals/skills/inner/fixtures/x/NOTE.md`;
      const files = tree(folder, baseIndex(), { [nested]: 'x' });
      const expected = 'spec-nfrs-stated/evals/skills/inner/fixtures/x/NOTE.md is an input to no claim';
      // ACT
      const messages = await run(coverage, files);
      // ASSERT
      expect(messages).toContain(expected);
    },
  );

  it('counts a comparison side as coverage in its own fixture only', async () => {
    // ARRANGE
    const index = baseIndex();
    index['spec-nfrs-stated'].claims = [];
    const uncovered = `spec-nfrs-stated/${SESSION}/intent.md is an input to no claim`;
    const covered = `spec-nfrs-missing/${SESSION}/intent.md is an input`;
    // ACT
    const messages = await run(coverage, tree(EVAL, index));
    // ASSERT
    expect(messages).toContain(uncovered);
    expect(messages).not.toContain(covered);
  });

  it('checks a suite in any folder that has a promptfoo config, and no test data in acceptance/', async () => {
    // ARRANGE
    const config = { 'suites/shop/promptfooconfig.yaml': '', 'acceptance/a/suite/promptfooconfig.yaml': '' };
    const { ctx, violations } = fakeRuleContext({
      ...config,
      ...tree('suites/shop', baseIndex(), { 'suites/shop/fixtures/spec-nfrs-stated/extra.md': 'x' }),
      ...tree('acceptance/a/suite', {}),
      ...suite('suites/shop', { SPC01: 'spec-nfrs-gone' }),
    });
    // ACT
    await caseFixture.check(ctx);
    await coverage.check(ctx);
    // ASSERT
    const messages = messagesOf(violations);
    expect(messages).toContain('case SPC01 selects "spec-nfrs-gone", which is no fixture');
    expect(messages).toContain('spec-nfrs-stated/extra.md is an input to no claim');
    expect(violations.every(({ file }) => file?.startsWith('suites/shop/'))).toBe(true);
  });
});
