/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HADR-006-adr-rule-markers.rules';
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

const rules = ruleSet.rules;

const DEMO_RULES = "export default { rules: { 'demo-rule': { async check() {} } } };";

function adrWith(decision: string, dosDonts: string): string {
  return `${FM}

# T

## Context

Why.

## Decision

${decision}

## Do's and Don'ts

${dosDonts}

## Consequences

So.

## Compliance and Enforcement

Enforced.

## References

Links.
`;
}

const decision = '### 1. Thing (📜 Rule: `demo-rule`)\n\n1. Body.';

describe('success cases', () => {
  describe('adr-rule-mentions', () => {
    it('passes when a rule is marked on both sides with an aligned back-reference', async () => {
      // ARRANGE
      const dosDonts = "1. **DO** it. (Decision 1, 📜 Rule: `demo-rule`)\n\n1. **DON'T** not.";
      const files = { [ADR_PATH]: adrWith(decision, dosDonts), [RULES_PATH]: DEMO_RULES };
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-rule-mentions'].check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('adr-rule-mentions', () => {
    it("fails when the Do's/Don'ts-side marker is missing", async () => {
      // ARRANGE
      const dosDonts = "1. **DO** it.\n\n1. **DON'T** not.";
      const files = { [ADR_PATH]: adrWith(decision, dosDonts), [RULES_PATH]: DEMO_RULES };
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-rule-mentions'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /needs its marker \(Decision <N>/.test(v.message))).toBe(true);
    });

    it('fails when a marker names a rule the rules file does not declare', async () => {
      // ARRANGE
      const decision = '### 1. Thing (📜 Rule: `demo-rule`)\n\nAlso ghosted. (📜 Rule: `ghost-rule`)\n\n1. Body.';
      const dosDonts = "1. **DO** it. (Decision 1, 📜 Rule: `demo-rule`)\n\n1. **DON'T** skip.";
      const { ctx, violations } = fakeRuleContext({ [ADR_PATH]: adrWith(decision, dosDonts), [RULES_PATH]: DEMO_RULES });
      // ACT
      await rules['adr-rule-mentions'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /names rule 'ghost-rule' but no such rule exists/.test(v.message))).toBe(true);
    });
  });
});

describe('edge cases', () => {
  describe('adr-rule-mentions (no rules file)', () => {
    it('flags markers as phantoms when the ADR has no rules file at all', async () => {
      // ARRANGE
      const decision = '### 1. Thing (📜 Rule: `demo-rule`)\n\n1. Body.';
      const { ctx, violations } = fakeRuleContext({ [ADR_PATH]: adrWith(decision, '1. **DO** x.') });
      // ACT
      await rules['adr-rule-mentions'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /names rule 'demo-rule' but no such rule exists/.test(v.message))).toBe(true);
    });
  });
});
