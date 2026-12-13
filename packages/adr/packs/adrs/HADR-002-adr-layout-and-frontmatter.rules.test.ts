/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HADR-002-adr-layout-and-frontmatter.rules';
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

const TEST_PATH = '.archgate/adrs/GEN-001-adr.rules.test.ts';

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

describe('success cases', () => {
  describe('adr-frontmatter', () => {
    it('passes a well-formed ADR', async () => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext(passingFiles());
      // ACT
      await rules['adr-frontmatter'].check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });

  describe('adr-governed-files', () => {
    it('passes a flat directory of ADR bundle files', async () => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext({ ...passingFiles(), [TEST_PATH]: '' });
      // ACT
      await rules['adr-governed-files'].check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });

  describe('adr-glob-inline', () => {
    it('passes an inline flow list and an absent paths key', async () => {
      // ARRANGE
      const files = passingFiles();
      files['.archgate/adrs/GEN-052-scopeless.md'] = VALID_ADR.replace('paths: [".archgate/adrs/**/*.md"]\n', '').replace(
        'id: GEN-001',
        'id: GEN-052',
      );
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-glob-inline'].check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('adr-frontmatter', () => {
    it("fails when type is not 'adr'", async () => {
      // ARRANGE
      const files = passingFiles();
      files[ADR_PATH] = VALID_ADR.replace('type: adr', 'type: spec');
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-frontmatter'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /type.*must be 'adr'/.test(v.message))).toBe(true);
    });

    it('fails when type is not the first key', async () => {
      // ARRANGE
      const files = passingFiles();
      files[ADR_PATH] = VALID_ADR.replace('type: adr\nid: GEN-001', 'id: GEN-001\ntype: adr');
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-frontmatter'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /must lead with 'type'/.test(v.message))).toBe(true);
    });

    it('fails when files: is absent', async () => {
      // ARRANGE
      const files = passingFiles();
      files[ADR_PATH] = VALID_ADR.replace('files: [".archgate/adrs/**/*.{md,ts}"]\n', '');
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-frontmatter'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /empty required key 'files'/.test(v.message))).toBe(true);
    });

    it('fails when files: is an empty value', async () => {
      // ARRANGE
      const files = passingFiles();
      files[ADR_PATH] = VALID_ADR.replace('files: [".archgate/adrs/**/*.{md,ts}"]', 'files:');
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-frontmatter'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /empty required key 'files'/.test(v.message))).toBe(true);
    });

    it('fails when description: is absent', async () => {
      // ARRANGE
      const files = passingFiles();
      files[ADR_PATH] = VALID_ADR.replace('description: "A well-formed fixture ADR."\n', '');
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-frontmatter'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /empty required key 'description'/.test(v.message))).toBe(true);
    });

    it('fails when rules: true has no sibling .rules.ts', async () => {
      // ARRANGE
      const files = passingFiles();
      delete files[RULES_PATH];
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-frontmatter'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /sibling.*does not exist/.test(v.message))).toBe(true);
    });
  });

  describe('adr-governed-files', () => {
    it('fails on a stray non-ADR-shaped file', async () => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext({ ...passingFiles(), '.archgate/adrs/notes.md': 'scratch' });
      // ACT
      await rules['adr-governed-files'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /does not match the ADR bundle shape/.test(v.message))).toBe(true);
    });

    it('fails on a file in a subdirectory', async () => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext({ ...passingFiles(), '.archgate/adrs/sub/GEN-050-nested.md': VALID_ADR });
      // ACT
      await rules['adr-governed-files'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /sits in a subdirectory/.test(v.message))).toBe(true);
    });

    it('fails on an ADR-less rules file (silently inert)', async () => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext({ ...passingFiles(), '.archgate/adrs/GEN-051-ghost.rules.ts': DEMO_RULES });
      // ACT
      await rules['adr-governed-files'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /has no backing ADR 'GEN-051-ghost.md'/.test(v.message))).toBe(true);
    });
  });

  describe('adr-glob-inline', () => {
    it('fails a block-style paths list', async () => {
      // ARRANGE
      const files = passingFiles();
      files[ADR_PATH] = VALID_ADR.replace('paths: [".archgate/adrs/**/*.md"]', 'paths:\n  - ".archgate/adrs/**/*.md"');
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-glob-inline'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /must be an inline flow list/.test(v.message))).toBe(true);
    });

    it('fails a block-style files list', async () => {
      // ARRANGE
      const files = passingFiles();
      files[ADR_PATH] = VALID_ADR.replace(
        'files: [".archgate/adrs/**/*.{md,ts}"]',
        'files:\n  - ".archgate/adrs/**/*.{md,ts}"',
      );
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-glob-inline'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /'files:' must be an inline flow list/.test(v.message))).toBe(true);
    });

    it('fails a null paths value', async () => {
      // ARRANGE
      const files = passingFiles();
      files[ADR_PATH] = VALID_ADR.replace('paths: [".archgate/adrs/**/*.md"]', 'paths: null');
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-glob-inline'].check(ctx);
      // ASSERT
      expect(violations.some((v) => /must be an inline flow list/.test(v.message))).toBe(true);
    });
  });
});

describe('edge cases', () => {
  describe('adr-frontmatter', () => {
    it('passes when keys after type are in arbitrary order', async () => {
      // ARRANGE
      const files = passingFiles();
      files[ADR_PATH] = VALID_ADR.replace(
        'files: [".archgate/adrs/**/*.{md,ts}"]\npaths: [".archgate/adrs/**/*.md"]',
        'paths: [".archgate/adrs/**/*.md"]\nfiles: [".archgate/adrs/**/*.{md,ts}"]',
      );
      const { ctx, violations } = fakeRuleContext(files);
      // ACT
      await rules['adr-frontmatter'].check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });
});
