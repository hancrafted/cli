/// <reference path="../rules.d.ts" />

import { describe, expect, it } from 'vitest';

import { fakeRuleContext } from '../rule-context.testing';
import ruleSet from './ARCH-025-accepted-shortcuts.rules';

function makeCtx(files: Record<string, unknown>) {
  const asText = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value));
  return fakeRuleContext(Object.fromEntries(Object.entries(files).map(([path, value]) => [path, asText(value)])));
}

const TODO = '.audit/hancrafted-monorepo.todo.md';
const OPEN_TODO = ['- [x] U3e done', '  - [ ] U3f move the files', '- [ ] U4 adr'].join('\n');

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
  describe('debt-record-names-open-unit', () => {
    it.each([
      ['U3', OPEN_TODO],
      ['U3d', '- [ ] U3dd a typo'],
    ])('does not let %s stand for a line of the todo that only starts like it', async (unit, todo) => {
      // ARRANGE
      const { ctx, violations } = debtRepo(record('D1', unit), todo);
      // ACT
      await debtRule.check(ctx);
      // ASSERT
      expect(violations.map((violation) => violation.message)).toEqual([
        `D1 names ${unit}, which no line of ${TODO} starts with. ${DEBT_SUFFIX}`,
      ]);
    });

    it.each([
      ['the unit that leads a line of several', 'U2e', '- [ ] U2e/U2f fixes'],
      ['a unit with one ticked and one open line', 'U3f', '- [x] U3f first line\n- [ ] U3f second line'],
    ])('counts %s as open', async (_, unit, todo) => {
      // ARRANGE
      const { ctx, violations } = debtRepo(record('D1', unit), todo);
      // ACT
      await debtRule.check(ctx);
      // ASSERT
      expect(violations).toEqual([]);
    });

    it('fails when the todo is missing, since no unit can be open', async () => {
      // ARRANGE
      const { ctx, violations } = makeCtx({ [DEBT]: record('D1', 'U3f') });
      // ACT
      await debtRule.check(ctx);
      // ASSERT
      expect(violations).toEqual([
        { message: `'${TODO}' is missing, so no record can name an open unit. ${DEBT_SUFFIX}`, file: TODO },
      ]);
    });
  });
});
