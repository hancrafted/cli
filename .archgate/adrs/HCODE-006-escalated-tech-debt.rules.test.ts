/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';
import ruleSet from './HCODE-006-escalated-tech-debt.rules';

interface Reported {
  message: string;
  file?: string;
}

function makeCtx(files: Record<string, unknown>) {
  const violations: Reported[] = [];
  const ctx = {
    projectRoot: '/repo',
    scopedFiles: Object.keys(files),
    changedFiles: [],
    async readJSON(path: string) {
      if (path in files) return files[path];
      throw new Error(`ENOENT: ${path}`);
    },
    async readFile(path: string) {
      if (typeof files[path] === 'string') return files[path];
      throw new Error(`ENOENT: ${path}`);
    },
    report: {
      violation: (reported: Reported) => violations.push(reported),
      warning: () => undefined,
      info: () => undefined,
    },
  } as unknown as RuleContext;
  return { ctx, violations };
}

const CONFIG = 'harness.config.json';
const TODO = '.audit/hancrafted-monorepo.todo.md';
const SUFFIX = '(HCODE-006 [exemption-names-removing-unit])';
const GLOBS = ['packages/markdown/src/*.ts'];
const OPEN_TODO = ['- [x] U3e done', '  - [ ] U3f move the files', '- [ ] U4 adr'].join('\n');

const rule = ruleSet.rules['exemption-names-removing-unit'];

function repo(config: Record<string, unknown>, todo: string | null = OPEN_TODO) {
  return makeCtx({ [CONFIG]: config, ...(todo === null ? {} : { [TODO]: todo }) });
}

describe('success cases', () => {
  describe('exemption-names-removing-unit', () => {
    it('passes a config that exempts nothing, without reading the todo', async () => {
      // ARRANGE
      const { ctx, violations } = repo({ adrExemptions: {}, adrExemptionUnits: {} }, null);
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });

    it('passes an exemption whose unit is open in the todo', async () => {
      // ARRANGE
      const { ctx, violations } = repo({
        adrExemptions: { 'HMOD-001': GLOBS },
        adrExemptionUnits: { 'HMOD-001': 'U3f' },
      });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });

    it('passes two ADRs that name two different open units', async () => {
      // ARRANGE
      const { ctx, violations } = repo({
        adrExemptions: { 'HMOD-001': GLOBS, 'HMOD-002': ['packages/host/src/*.ts'] },
        adrExemptionUnits: { 'HMOD-001': 'U3f', 'HMOD-002': 'U4' },
      });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('exemption-names-removing-unit', () => {
    it('fails an exemption that has no unit entry', async () => {
      // ARRANGE
      const { ctx, violations } = repo({ adrExemptions: { 'HMOD-001': GLOBS } });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations).toEqual([
        {
          message: `adrExemptions lists globs for 'HMOD-001' but adrExemptionUnits has no unit for it; name the unit that removes the exemption. ${SUFFIX}`,
          file: CONFIG,
        },
      ]);
    });

    it('fails an exemption whose unit value is not a unit id', async () => {
      // ARRANGE
      const { ctx, violations } = repo({
        adrExemptions: { 'HMOD-001': GLOBS },
        adrExemptionUnits: { 'HMOD-001': 'soon' },
      });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations.map((reported) => reported.message)).toEqual([
        `adrExemptionUnits['HMOD-001'] is 'soon', not a unit id such as U3f. ${SUFFIX}`,
      ]);
    });

    it('fails a unit that no line of the todo starts with', async () => {
      // ARRANGE
      const { ctx, violations } = repo({
        adrExemptions: { 'HMOD-001': GLOBS },
        adrExemptionUnits: { 'HMOD-001': 'U9' },
      });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations.map((reported) => reported.message)).toEqual([
        `adrExemptionUnits['HMOD-001'] names U9, which no line of ${TODO} starts with. ${SUFFIX}`,
      ]);
    });

    it('fails a unit that is ticked while its exemption stays', async () => {
      // ARRANGE
      const { ctx, violations } = repo({
        adrExemptions: { 'HMOD-001': GLOBS },
        adrExemptionUnits: { 'HMOD-001': 'U3e' },
      });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations.map((reported) => reported.message)).toEqual([
        `adrExemptionUnits['HMOD-001'] names U3e, which is ticked while the exemption stays; remove the exemption or reopen the unit. ${SUFFIX}`,
      ]);
    });

    it('fails a unit entry for an ADR that lists no glob', async () => {
      // ARRANGE
      const { ctx, violations } = repo({ adrExemptions: {}, adrExemptionUnits: { 'HMOD-001': 'U3f' } });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations.map((reported) => reported.message)).toEqual([
        `adrExemptionUnits has 'HMOD-001' but adrExemptions lists no glob for it; delete the entry. ${SUFFIX}`,
      ]);
    });

    it('fails an exemption when the todo cannot be read', async () => {
      // ARRANGE
      const { ctx, violations } = repo(
        { adrExemptions: { 'HMOD-001': GLOBS }, adrExemptionUnits: { 'HMOD-001': 'U3f' } },
        null,
      );
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations).toEqual([
        { message: `'${TODO}' is missing, so no exemption can name an open unit. ${SUFFIX}`, file: TODO },
      ]);
    });

    it('fails when harness.config.json is missing', async () => {
      // ARRANGE
      const { ctx, violations } = makeCtx({});
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations).toEqual([
        { message: `'${CONFIG}' is missing or is not a JSON object. ${SUFFIX}`, file: CONFIG },
      ]);
    });
  });
});

describe('edge cases', () => {
  describe('exemption-names-removing-unit', () => {
    it('treats an empty glob list as no exemption', async () => {
      // ARRANGE
      const { ctx, violations } = repo({ adrExemptions: { 'HMOD-001': [] } });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });

    it('does not let U3 stand for the open line of U3f', async () => {
      // ARRANGE
      const { ctx, violations } = repo({
        adrExemptions: { 'HMOD-001': GLOBS },
        adrExemptionUnits: { 'HMOD-001': 'U3' },
      });
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations.map((reported) => reported.message)).toEqual([
        `adrExemptionUnits['HMOD-001'] names U3, which no line of ${TODO} starts with. ${SUFFIX}`,
      ]);
    });

    it('does not open a unit for a line that only starts like one, such as U3dd for U3d', async () => {
      // ARRANGE
      const { ctx, violations } = repo(
        { adrExemptions: { 'HMOD-001': GLOBS }, adrExemptionUnits: { 'HMOD-001': 'U3d' } },
        '- [ ] U3dd a typo',
      );
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations.map((reported) => reported.message)).toEqual([
        `adrExemptionUnits['HMOD-001'] names U3d, which no line of ${TODO} starts with. ${SUFFIX}`,
      ]);
    });

    it('reads the unit that leads a line of several, such as U2e/U2f', async () => {
      // ARRANGE
      const { ctx, violations } = repo(
        { adrExemptions: { 'HMOD-001': GLOBS }, adrExemptionUnits: { 'HMOD-001': 'U2e' } },
        '- [ ] U2e/U2f fixes',
      );
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });

    it('counts a unit as open when any line that starts with it is unticked', async () => {
      // ARRANGE
      const { ctx, violations } = repo(
        { adrExemptions: { 'HMOD-001': GLOBS }, adrExemptionUnits: { 'HMOD-001': 'U3f' } },
        ['- [x] U3f first line', '- [ ] U3f second line'].join('\n'),
      );
      // ACT
      await rule.check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });
});
