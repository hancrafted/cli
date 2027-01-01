import { describe, expect, it } from 'vitest';

import type { ModuleAudit } from '../../../response-contract/index.ts';
import { auditReport, auditVerdict } from './audit-report.pure.ts';

const ZULU_AUDIT: ModuleAudit = {
  rules: [
    {
      rule: { ruleId: 'reference', selector: { folders: ['zulu/'] }, intent: 'Zulu references stay current' },
      won: 2,
      shadowed: 0,
      shadowedBy: [],
      excluded: 0,
    },
  ],
};

const ALPHA_AUDIT: ModuleAudit = {
  rules: [
    {
      rule: { ruleId: 'reference', selector: { folders: ['alpha/'] }, intent: 'Alpha references stay current' },
      won: 1,
      shadowed: 0,
      shadowedBy: [],
      excluded: 0,
    },
  ],
};

describe('success cases', () => {
  describe('auditReport', () => {
    it('keeps duplicate rule ids apart under their Modules, in declared order', () => {
      // ARRANGE
      const expected = [
        { module: 'zulu', ruleId: 'reference', won: 2 },
        { module: 'alpha', ruleId: 'reference', won: 1 },
      ];
      // ACT
      const actual = auditReport([
        { module: 'zulu', answer: ZULU_AUDIT },
        { module: 'alpha', answer: ALPHA_AUDIT },
      ]).modules.map((block) => ({
        module: block.module,
        ruleId: block.rules[0].rule.ruleId,
        won: block.rules[0].won,
      }));
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('auditVerdict', () => {
    it('composes every Module that tallied into the report, in declared order', () => {
      // ARRANGE
      const expected = {
        kind: 'audited',
        result: {
          modules: [
            { module: 'zulu', ...ZULU_AUDIT },
            { module: 'alpha', ...ALPHA_AUDIT },
          ],
        },
      };
      // ACT
      const actual = auditVerdict([
        { module: 'zulu', answer: ZULU_AUDIT },
        { module: 'alpha', answer: ALPHA_AUDIT },
      ]);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('failure cases', () => {
  describe('auditReport', () => {
    it('names a Module that declares no rules instead of dropping its empty audit', () => {
      // ARRANGE
      const expected = [{ module: 'ruleless', rules: [] }];
      // ACT
      const actual = auditReport([{ module: 'ruleless', answer: { rules: [] } }]).modules;
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });

  describe('auditVerdict', () => {
    it('refuses the whole audit when one Module could not read a candidate file', () => {
      // ARRANGE
      const unreadable = '/corpus/docs/locked.md';
      const expected = { kind: 'unreadable', path: unreadable };
      // ACT
      const actual = auditVerdict([
        { module: 'zulu', answer: ZULU_AUDIT },
        { module: 'alpha', answer: { kind: 'unreadable', path: unreadable } },
      ]);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});

describe('edge cases', () => {
  describe('auditReport', () => {
    it('returns no Module blocks when no Module was declared', () => {
      // ARRANGE
      const noAnswers: readonly [] = [];
      // ACT
      const actual = auditReport(noAnswers);
      // ASSERT
      expect(actual.modules).toEqual([]);
    });
  });

  describe('auditVerdict', () => {
    it('reports the first refusal in declared Module order when two Modules refuse', () => {
      // ARRANGE
      const first = '/corpus/docs/first.md';
      const expected = { kind: 'unreadable', path: first };
      // ACT
      const actual = auditVerdict([
        { module: 'zulu', answer: { kind: 'unreadable', path: first } },
        { module: 'alpha', answer: { kind: 'unreadable', path: '/corpus/docs/second.md' } },
      ]);
      // ASSERT
      expect(actual).toEqual(expected);
    });
  });
});
