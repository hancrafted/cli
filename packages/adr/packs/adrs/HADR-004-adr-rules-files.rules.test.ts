/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HADR-004-adr-rules-files.rules';
import { fakeRuleContext } from '../rule-context.testing';

const RULES_PATH = '.archgate/adrs/GEN-001-adr.rules.ts';

const rules = ruleSet.rules;

const TEST_PATH = '.archgate/adrs/GEN-001-adr.rules.test.ts';

const DEMO_RULES = "export default { rules: { 'demo-rule': { async check() {} } } };";

describe('success cases', () => {
  describe('adr-rules-test-sibling', () => {
    it('passes when a rules file has its sibling test', async () => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext({ [RULES_PATH]: DEMO_RULES, [TEST_PATH]: '' });
      // ACT
      await rules['adr-rules-test-sibling'].check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });

  describe('adr-message-provenance', () => {
    it('passes when every rule embeds its provenance tag', async () => {
      // ARRANGE
      const src =
        "export default { rules: { 'demo-rule': { async check(ctx) { ctx.report.violation({ message: '(GEN-001 [demo-rule])' }); } } } };";
      const { ctx, violations } = fakeRuleContext({ [RULES_PATH]: src });
      // ACT
      await rules['adr-message-provenance'].check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });

  describe('adr-error-tier', () => {
    it('passes rules declaring error severity or none', async () => {
      // ARRANGE
      const src =
        "export default { rules: { 'demo-rule': { severity: 'error', async check() {} }, 'other-rule': { async check() {} } } };";
      const { ctx, violations } = fakeRuleContext({ [RULES_PATH]: src });
      // ACT
      await rules['adr-error-tier'].check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('adr-rules-test-sibling', () => {
    it('fails when the sibling test is absent', async () => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext({ [RULES_PATH]: DEMO_RULES });
      // ACT
      await rules['adr-rules-test-sibling'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /no sibling test/.test(v.message))).toBe(true);
    });
  });

  describe('adr-message-provenance', () => {
    it('fails when a rule omits its provenance tag', async () => {
      // ARRANGE
      const src =
        "export default { rules: { 'demo-rule': { async check(ctx) { ctx.report.violation({ message: 'no tag here' }); } } } };";
      const { ctx, violations } = fakeRuleContext({ [RULES_PATH]: src });
      // ACT
      await rules['adr-message-provenance'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /must embed the provenance literal/.test(v.message))).toBe(true);
    });
  });

  describe('adr-error-tier', () => {
    it('fails a warning-tier rule', async () => {
      // ARRANGE
      const src = "export default { rules: { 'demo-rule': { severity: 'warning', async check() {} } } };";
      const { ctx, violations } = fakeRuleContext({ [RULES_PATH]: src });
      // ACT
      await rules['adr-error-tier'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /runs every rule at 'error'/.test(v.message))).toBe(true);
    });
  });
});

describe('edge cases', () => {
  describe('adr-message-provenance', () => {
    it('skips a rules file whose name carries no ADR id', async () => {
      // ARRANGE
      const src =
        "export default { rules: { 'demo-rule': { async check(ctx) { ctx.report.violation({ message: 'no tag here' }); } } } };";
      const { ctx, violations } = fakeRuleContext({ '.archgate/adrs/notes.rules.ts': src });
      // ACT
      await rules['adr-message-provenance'].check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });
});
