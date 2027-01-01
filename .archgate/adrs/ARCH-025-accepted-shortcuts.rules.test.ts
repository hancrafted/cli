/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext } from '../rule-context.testing';
import ruleSet from './ARCH-025-accepted-shortcuts.rules';

function makeCtx(files: Record<string, unknown>) {
  const asText = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value));
  return fakeRuleContext(Object.fromEntries(Object.entries(files).map(([path, value]) => [path, asText(value)])));
}

const CONFIG = 'harness.config.json';
const TODO = '.audit/hancrafted-monorepo.todo.md';
const SUFFIX = '(ARCH-025 [exemption-names-removing-unit])';
const GLOBS = ['packages/markdown/src/*.ts'];
const OPEN_TODO = ['- [x] U3e done', '  - [ ] U3f move the files', '- [ ] U4 adr'].join('\n');

const rule = ruleSet.rules['exemption-names-removing-unit'];
const debtRule = ruleSet.rules['debt-record-names-open-unit'];
const DEBT = '.audit/hancrafted-monorepo.debt.md';
const DEBT_SUFFIX = '(ARCH-025 [debt-record-names-open-unit])';

const overrideRule = ruleSet.rules['override-names-its-ticket'];
const TICKET = 'https://github.com/hancrafted/cli/issues/98';
const oxlintRepo = (comment: string, severity = '"off"') =>
  makeCtx({
    '.oxlintrc.json': [
      '{',
      '  "rules": { "hancrafted/no-comments": "error" }, // "overrides": [',
      '  "overrides": [',
      '    { "files": ["a/**"], "rules": { "max-lines": "off" } },',
      `    { ${comment}`,
      `      "files": ["b/**"], "rules": { "hancrafted/no-comments": ${severity} } }`,
      '  ]',
      '}',
    ].join('\n'),
  });

const record = (id: string, unit: string): string =>
  [`## ${id} A shortcut`, '', '- Where: a file', '- Removing unit: ' + unit, ''].join('\n');

function debtRepo(debt: string | null, todo: string = OPEN_TODO) {
  return makeCtx({ [TODO]: todo, ...(debt === null ? {} : { [DEBT]: debt }) });
}

function repo(config: Record<string, unknown>, todo: string | null = OPEN_TODO) {
  return makeCtx({ [CONFIG]: config, ...(todo === null ? {} : { [TODO]: todo }) });
}

describe('success cases', () => {
  describe('override-names-its-ticket', () => {
    it.each([
      [`// The parser writes its own comments: ${TICKET}`, '"off"'],
      [`/* The parser writes its own comments.\n ${TICKET} */`, '"off"'],
      ['', '["error"]'],
    ])('passes the comment "%s" with %s', async (comment, severity) => {
      // ARRANGE
      const { ctx, violations } = oxlintRepo(comment, severity);
      // ACT
      await overrideRule.check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });
  });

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

  describe('debt-record-names-open-unit', () => {
    it('passes a record whose removing unit is open, and no debt file at all', async () => {
      // ARRANGE
      const open = debtRepo(`${record('D1', 'U3f, which moves the files')}\n${record('D2', 'U4')}`);
      const absent = debtRepo(null);
      // ACT
      await debtRule.check(open.ctx);
      await debtRule.check(absent.ctx);
      // ASSERT
      expect([...open.violations, ...absent.violations]).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('override-names-its-ticket', () => {
    it.each([
      ['', '"off"', 'without its reason and a link to the ticket'],
      [`// ${TICKET}`, '"allow"', 'without its reason;'],
      ['// The parser writes its own comments.', '["warn"]', 'without a link to the ticket'],
    ])('fails the comment "%s" with %s', async (comment, severity, expected) => {
      // ARRANGE
      const { ctx, violations } = oxlintRepo(comment, severity);
      // ACT
      await overrideRule.check(ctx);
      // ASSERT
      expect(violations).toHaveLength(1);
      expect(violations[0]).toMatchObject({ file: '.oxlintrc.json', line: 5 });
      expect(violations[0].message).toContain(expected);
    });
  });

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

  describe('debt-record-names-open-unit', () => {
    it('fails a record whose removing unit is ticked', async () => {
      // ARRANGE
      const { ctx, violations } = debtRepo(record('D3', 'U3e'));
      // ACT
      await debtRule.check(ctx);
      // ASSERT
      expect(violations).toEqual([
        {
          message: `D3 names U3e, which is ticked while the record stays; remove the record with its fence or reopen the unit. ${DEBT_SUFFIX}`,
          file: DEBT,
        },
      ]);
    });

    it('fails a record that names a unit the todo lacks, one with no unit id and one with no removing-unit line', async () => {
      // ARRANGE
      const debt = [record('D4', 'U9'), record('D5', 'later'), '## D6 No end', '', '- Where: a file', ''].join('\n');
      const { ctx, violations } = debtRepo(debt);
      // ACT
      await debtRule.check(ctx);
      // ASSERT
      expect(violations.map((violation) => violation.message)).toEqual([
        `D4 names U9, which no line of ${TODO} starts with. ${DEBT_SUFFIX}`,
        `D5 names no unit id such as U5e at the start of its removing-unit line. ${DEBT_SUFFIX}`,
        `D6 has no '- Removing unit:' line. ${DEBT_SUFFIX}`,
      ]);
    });

    it('reads only the unit ids that open the line, so a ticked unit named later in prose passes and a leading ticked one fails', async () => {
      // ARRANGE
      const proseLater = record('D7', 'U5e and U4, the live run; U3e moved the spawn');
      const leadingTicked = record('D8', 'U4, U3e, which moved the spawn');
      const proseFirst = record('D9', 'the live run, U4');
      const { ctx, violations } = debtRepo(
        [proseLater, leadingTicked, proseFirst].join('\n'),
        `${OPEN_TODO}\n- [ ] U5e live run\n`,
      );
      // ACT
      await debtRule.check(ctx);
      // ASSERT
      expect(violations.map((violation) => violation.message)).toEqual([
        `D8 names U3e, which is ticked while the record stays; remove the record with its fence or reopen the unit. ${DEBT_SUFFIX}`,
        `D9 names no unit id such as U5e at the start of its removing-unit line. ${DEBT_SUFFIX}`,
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

  describe('debt-record-names-open-unit', () => {
    it('fails when the todo is missing, since no unit can be open', async () => {
      // ARRANGE
      const { ctx, violations } = makeCtx({ [DEBT]: record('D1', 'U3f') });
      // ACT
      await debtRule.check(ctx);
      // ASSERT
      expect(violations).toHaveLength(1);
    });
  });
});
