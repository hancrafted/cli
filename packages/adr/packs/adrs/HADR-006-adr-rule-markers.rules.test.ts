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

const node = (type: string, fields: Record<string, unknown>): EsTreeNode => ({ type, ...fields });
const objectOf = (entries: Record<string, EsTreeNode>): EsTreeNode =>
  node('ObjectExpression', {
    properties: Object.entries(entries).map(([key, value]) =>
      node('Property', { key: node('Literal', { value: key }), value }),
    ),
  });
const named = (name: string): EsTreeNode => node('Identifier', { name });
const constant = (name: string, init: EsTreeNode): EsTreeNode =>
  node('VariableDeclaration', { declarations: [node('VariableDeclarator', { id: named(name), init })] });
const programOf = (...body: EsTreeNode[]): EsTreeProgram => ({ type: 'Program', sourceType: 'module', body });
const exported = (declaration: EsTreeNode): EsTreeNode => node('ExportDefaultDeclaration', { declaration });

const DEMO_RULES = objectOf({ 'demo-rule': objectOf({}) });
const DEMO_PROGRAM = programOf(exported(objectOf({ rules: DEMO_RULES })));
const contextWith = (adr: string, program = DEMO_PROGRAM) =>
  fakeRuleContext({ [ADR_PATH]: adr, [RULES_PATH]: '' }, { programs: { [RULES_PATH]: program } });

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
      const { ctx, violations } = contextWith(adrWith(decision, dosDonts));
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
      const { ctx, violations } = contextWith(adrWith(decision, dosDonts));
      // ACT
      await rules['adr-rule-mentions'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /needs its marker \(Decision <N>/.test(v.message))).toBe(true);
    });

    it('fails when a marker names a rule the rules file does not declare', async () => {
      // ARRANGE
      const decision = '### 1. Thing (📜 Rule: `demo-rule`)\n\nAlso ghosted. (📜 Rule: `ghost-rule`)\n\n1. Body.';
      const dosDonts = "1. **DO** it. (Decision 1, 📜 Rule: `demo-rule`)\n\n1. **DON'T** skip.";
      const { ctx, violations } = contextWith(adrWith(decision, dosDonts));
      // ACT
      await rules['adr-rule-mentions'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /names rule 'ghost-rule' but no such rule exists/.test(v.message))).toBe(true);
    });
  });
});

describe('edge cases', () => {
  describe('adr-rule-mentions (declared rules)', () => {
    const marked = adrWith(decision, '1. **DO** it. (Decision 1, 📜 Rule: `demo-rule`)');

    it('takes no quoted key outside the exported rule set for a rule', async () => {
      // ARRANGE
      const messages = constant('MESSAGES', objectOf({ 'not-a-rule': objectOf({}) }));
      const program = programOf(messages, exported(objectOf({ rules: DEMO_RULES })));
      const { ctx, violations } = contextWith(marked, program);
      // ACT
      await rules['adr-rule-mentions'].check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });

    it('follows a rule set that a constant of the file holds', async () => {
      // ARRANGE
      const more = objectOf({ 'demo-rule': objectOf({}), 'unmarked-rule': objectOf({}) });
      const program = programOf(constant('rules', more), exported(objectOf({ rules: named('rules') })));
      const { ctx, violations } = contextWith(marked, program);
      // ACT
      await rules['adr-rule-mentions'].check(ctx);
      // ASSERT
      expect(violations).toHaveLength(2);
      expect(violations.every((violation) => violation.message.includes("'unmarked-rule'"))).toBe(true);
    });
  });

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
