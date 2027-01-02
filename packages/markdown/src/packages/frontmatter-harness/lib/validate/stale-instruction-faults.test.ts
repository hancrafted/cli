import { describe, expect, it } from 'vitest';

import {
  moduleInstructionFaults,
  ruleInstructionFaults,
  unusedInstructionFaults,
} from './stale-instruction-faults.pure.ts';

const SECTION_AT = ['frontmatter'];
const RULE_AT = ['frontmatter', 'rules', 0];
const SENTENCE = 'Re-verify this against the source before quoting it.';

const requiring = { fields: { stale_after: { presence: 'required' } } };
const silent = { ruleId: 'notes', intent: 'Notes say what they are', folders: ['docs/'] };

const fault = (code: string, key: readonly (string | number)[]): unknown => expect.objectContaining({ code, key });
const unused = [fault('CONFIG_ASSESS_WITHOUT_REQUIRED_FIELD', RULE_AT)];

describe('success cases', () => {
  it('accepts a sentence and an absent key in the section and in a rule', () => {
    // ARRANGE
    const written = [{ staleInstruction: SENTENCE }, {}];
    // ACT
    const actual = written.flatMap((each) => [
      ...moduleInstructionFaults(each, SECTION_AT),
      ...ruleInstructionFaults(each, RULE_AT),
    ]);
    // ASSERT
    expect(actual).toEqual([]);
  });

  it('accepts a sentence of the rule or of the section when the rule requires stale_after', () => {
    // ARRANGE
    const ofTheRule = { ...requiring, staleInstruction: SENTENCE };
    // ACT
    const actual = [
      ...unusedInstructionFaults(ofTheRule, RULE_AT, undefined),
      ...unusedInstructionFaults(requiring, RULE_AT, SENTENCE),
    ];
    // ASSERT
    expect(actual).toEqual([]);
  });
});

describe('failure cases', () => {
  it.each([null, {}, { stale: SENTENCE }, [SENTENCE], 3])('refuses %j, which is no sentence', (staleInstruction) => {
    // ARRANGE
    const written = { staleInstruction };
    const expected = [
      fault('CONFIG_INVALID_VALUE', [...SECTION_AT, 'staleInstruction']),
      fault('CONFIG_INVALID_VALUE', [...RULE_AT, 'staleInstruction']),
    ];
    // ACT
    const actual = [...moduleInstructionFaults(written, SECTION_AT), ...ruleInstructionFaults(written, RULE_AT)];
    // ASSERT
    expect(actual).toEqual(expected);
  });

  it('reports a sentence of the rule or of the section that no file can trigger', () => {
    // ARRANGE
    const ofTheRule = { ...silent, staleInstruction: SENTENCE };
    // ACT
    const actual = [
      unusedInstructionFaults(ofTheRule, RULE_AT, undefined),
      unusedInstructionFaults(silent, RULE_AT, SENTENCE),
    ];
    // ASSERT
    expect(actual).toEqual([unused, unused]);
  });
});

describe('edge cases', () => {
  it('lets only a rule write an empty sentence, which declines the one of the section', () => {
    // ARRANGE
    const empty = { ...silent, staleInstruction: '' };
    // ACT
    const actual = [
      moduleInstructionFaults(empty, SECTION_AT),
      ruleInstructionFaults(empty, RULE_AT),
      unusedInstructionFaults(empty, RULE_AT, SENTENCE),
    ];
    // ASSERT
    expect(actual).toEqual([[fault('CONFIG_INVALID_VALUE', [...SECTION_AT, 'staleInstruction'])], [], []]);
  });

  it('does not accept an optional stale_after, which is the accidental case', () => {
    // ARRANGE
    const rule = { ...silent, fields: { stale_after: { presence: 'optional' } } };
    // ACT
    const actual = unusedInstructionFaults(rule, RULE_AT, SENTENCE);
    // ASSERT
    expect(actual).toEqual(unused);
  });

  it('exempts a rule that forbids frontmatter, which has no field to require', () => {
    // ARRANGE
    const rule = { fileNames: ['index.md'], frontmatter: 'forbidden' };
    // ACT
    const actual = unusedInstructionFaults(rule, RULE_AT, SENTENCE);
    // ASSERT
    expect(actual).toEqual([]);
  });
});
