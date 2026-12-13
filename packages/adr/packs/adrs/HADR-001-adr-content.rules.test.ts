/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HADR-001-adr-content.rules';
import { fakeRuleContext } from '../rule-context.testing';

const ADR_PATH = '.archgate/adrs/GEN-001-adr.md';
const RULES_PATH = '.archgate/adrs/GEN-001-adr.rules.ts';

const FM = `---
type: adr
id: GEN-001
title: "ADR Contract"
domain: general
rules: true
files: [".archgate/adrs/**/*.{md,ts}"]
paths: [".archgate/adrs/**/*.md"]
description: "A well-formed fixture ADR."
---`;

const BODY = `
# ADR Contract

## Context

Why.

## Decision

Decided.

## Do's and Don'ts

Do this.

## Consequences

So.

## Compliance and Enforcement

Enforced.

## References

Links.
`;

const VALID_ADR = `${FM}\n${BODY}`;

function passingFiles(): Record<string, string> {
  return {
    [ADR_PATH]: VALID_ADR,
    [RULES_PATH]: 'export default { rules: {} };',
  };
}

const rules = ruleSet.rules;

describe('success cases', () => {
  describe('adr-size-budget', () => {
    it('passes an ADR under the budget', async () => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext(passingFiles());
      // ACT
      await rules['adr-size-budget'].check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('adr-size-budget', () => {
    it('fails an ADR over the budget', async () => {
      // ARRANGE
      const files = passingFiles();
      files[ADR_PATH] = VALID_ADR + 'x'.repeat(12_000);
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-size-budget'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /over the 12000-character budget/.test(v.message))).toBe(true);
    });
  });
});

describe('edge cases', () => {
  describe('adr-size-budget', () => {
    it('counts astral rule markers as one character each', async () => {
      // ARRANGE
      const files = passingFiles();
      files[ADR_PATH] = 'a'.repeat(11_999) + '\u{1F4DC}';
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-size-budget'].check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });
});
