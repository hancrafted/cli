/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HADR-005-adr-symlink-claude-rules.rules';
import { fakeRuleContext, type Reported } from '../rule-context.testing';

const ADR_PATH = '.archgate/adrs/HADR-005-adr-symlink-claude-rules.md';
const LINK_PATH = '.claude/rules/hadr-005-adr-symlink-claude-rules.md';

const SCOPED_ADR = `---
type: adr
id: HADR-005
title: "ADR Symlink for Claude Code Rules"
domain: general
rules: true
files: [".archgate/adrs/**/*.md"]
paths: [".archgate/adrs/**/*.md"]
---

# ADR Symlink for Claude Code Rules
`;

function passingFiles(): Record<string, string> {
  return { [ADR_PATH]: SCOPED_ADR };
}

const NO_SYMLINK = /no runtime symlink/;
const UNSCOPED_ENTRY = /a runtime entry exists/;
const ORPHAN_ENTRY = /has no backing ADR/;
const PROVENANCE = '(HADR-005 [adr-claude-rules-symlink])';

const rule = ruleSet.rules['adr-claude-rules-symlink'];

const messagesOf = (violations: Reported[]) => violations.map((v) => v.message).join('\n');

describe('success cases', () => {
  describe('adr-claude-rules-symlink', () => {
    it('passes when a scoped ADR has a runtime symlink', async () => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext(passingFiles(), { symlinks: [LINK_PATH] });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('adr-claude-rules-symlink', () => {
    it('fails when a scoped ADR has no runtime symlink', async () => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext(passingFiles());
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(messagesOf(violations)).toMatch(NO_SYMLINK);
    });

    it('fails when an ADR with empty paths still has a runtime entry', async () => {
      // ARRANGE
      const files = passingFiles();
      files[ADR_PATH] = SCOPED_ADR.replace('paths: [".archgate/adrs/**/*.md"]', 'paths: []');
      const { ctx, violations } = fakeRuleContext(files, { symlinks: [LINK_PATH] });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(messagesOf(violations)).toMatch(UNSCOPED_ENTRY);
    });

    it('fails on an orphaned ADR-named runtime symlink', async () => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext(passingFiles(), {
        symlinks: [LINK_PATH, '.claude/rules/gen-999-ghost.md'],
      });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(messagesOf(violations)).toMatch(ORPHAN_ENTRY);
    });

    it('carries the GEN-002 provenance tag in its messages', async () => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext(passingFiles());
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(messagesOf(violations)).toContain(PROVENANCE);
    });
  });
});

describe('edge cases', () => {
  describe('adr-claude-rules-symlink', () => {
    it('leaves a hand-written, non-ADR-named rule file alone', async () => {
      // ARRANGE
      const { ctx, violations } = fakeRuleContext(passingFiles(), {
        symlinks: [LINK_PATH, '.claude/rules/house-style.md'],
      });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });
});
