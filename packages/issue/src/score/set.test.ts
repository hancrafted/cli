import { describe, expect, it } from 'vitest';
import type { TriageConfig } from '../config/config.types.ts';
import { scoreSet } from '../fixtures/score-fixtures.pure.ts';
import { configDocument } from '../fixtures/triage-fixtures.pure.ts';
import { parseSet } from './set.pure.ts';

const config = configDocument() as TriageConfig;

const [first, ...others] = scoreSet().cases;

const withFirst = (changes: object) => ({ ...scoreSet(), cases: [{ ...first, ...changes }, ...others] });

const expecting = (type: object) => withFirst({ expected: { ...first?.expected, type } });

const correction = {
  case: 'case-01',
  field: 'type',
  expected: { must: ['bug'], may: ['bug'] },
  reason: 'r',
  by: 'han',
};

function problemsOf(set: unknown, corrections: unknown = []): readonly string[] {
  const parsed = parseSet({ set, corrections }, config);
  return parsed.kind === 'refused' ? parsed.problems : [];
}

describe('success cases', () => {
  it('reads a set with its corrections', () => {
    // ARRANGE
    const documents = { set: scoreSet(), corrections: [correction] };
    // ACT
    const actual = parseSet(documents, config);
    // ASSERT
    expect(actual).toEqual({ kind: 'parsed', ...documents });
  });
});

describe('failure cases', () => {
  it.each([
    ['a branch as the commit', { ...scoreSet(), codeAt: 'main' }, 'set.codeAt: must be the hash of a commit'],
    ['no bar', { ...scoreSet(), bars: {} }, 'set.bars: must not be empty'],
    ['a bar of 0', { ...scoreSet(), bars: { type: 0, domain: 1 } }, 'set.bars.type: must be a whole number above 0'],
    [
      'a bar for an unknown field',
      { ...scoreSet(), bars: { type: 1, domain: 1, size: 1 } },
      'set.bars.size: the config has no field "size"',
    ],
    [
      'a field without a bar',
      { ...scoreSet(), bars: { type: 1 } },
      'set.bars: has no bar for the field "domain" that a case expects',
    ],
    [
      'a link that breaks the report',
      withFirst({ source: { url: 'https://a.b/)x', commits: [] } }),
      'set.cases[0].source.url: must be a web address',
    ],
    ['a case that comes twice', withFirst({ id: 'case-02' }), 'set.cases: "case-02" comes twice'],
    [
      'a case that expects nothing for a field',
      withFirst({ expected: { type: { must: ['bug'], may: ['bug'] } } }),
      'set.cases: case-01 expects nothing for the field "domain"',
    ],
    [
      'an unknown value',
      expecting({ must: ['chore'], may: ['chore'] }),
      'set.cases: case-01.type: the field has no value "chore"',
    ],
    [
      'none beside another value',
      withFirst({
        expected: { ...first?.expected, domain: { must: ['none', 'markdown'], may: ['none', 'markdown'] } },
      }),
      'set.cases: case-01.domain: no proposal can meet it, because the field takes at least one value, or "none" alone',
    ],
    [
      'no value for a field that takes some or none',
      withFirst({ expected: { ...first?.expected, domain: { must: [], may: [] } } }),
      'set.cases: case-01.domain: no proposal can meet it, because the field takes at least one value, or "none" alone',
    ],
    [
      'none for a field with one value',
      expecting({ must: ['none'], may: ['none'] }),
      'set.cases: case-01.type: the field has no value "none"',
    ],
    [
      'a label that must but may not be there',
      expecting({ must: ['bug'], may: ['feature'] }),
      'set.cases: case-01.type: "may" must hold each value of "must"',
    ],
  ])('refuses %s', (_what, set, problem) => {
    // ARRANGE
    const expected = [problem];
    // ACT
    const actual = problemsOf(set);
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it.each([
    ['without a reason', { ...correction, reason: '' }, 'corrections[0].reason: must be a text that is not empty'],
    ['without a name', { ...correction, by: ' ' }, 'corrections[0].by: must be a text that is not empty'],
    ['for an unknown case', { ...correction, case: 'case-09' }, 'corrections[0].case: the set has no case "case-09"'],
    [
      'for a field that is not scored',
      { ...correction, field: 'concern', expected: { must: [], may: [] } },
      'corrections[0].field: the set scores no field "concern"',
    ],
    [
      'for an unknown value',
      { ...correction, expected: { must: ['chore'], may: ['chore'] } },
      'corrections[0].expected: the field has no value "chore"',
    ],
  ])('refuses a correction %s', (_how, given, problem) => {
    // ARRANGE
    const expected = [problem];
    // ACT
    const actual = problemsOf(scoreSet(), [given]);
    // ASSERT
    expect(actual).toEqual(expected);
  });
});

describe('edge cases', () => {
  it('refuses two corrections of the same field of a case', () => {
    // ARRANGE
    const expected = ['corrections: case-01 type is corrected twice'];
    // ACT
    const actual = problemsOf(scoreSet(), [correction, correction]);
    // ASSERT
    expect(actual).toEqual(expected);
  });
});
