import { describe, expect, it } from 'vitest';
import { type Approval, approvalsOf, isAcceptanceFile, newApprovals, refusalsOf } from './acceptance-lock.ts';

const SUITE = 'packages/slots/acceptance/pool.test.ts';
const GOLDEN = 'packages/slots/acceptance/expected/pool.json';
const TICKET = 'https://github.com/hancrafted/cli/issues/98';
const OPEN_GAP = `it.fails('a', () => {\n  expect(1).toBe(2);\n});\nit.fails('b', () => {});\n`;

type Suites = Record<string, string>;

const refused = (base: Suites, head: Suites, approvals: Approval[] = []) =>
  refusalsOf({
    base: new Map(Object.entries(base)),
    head: new Map(Object.entries(head)),
    approvals,
    sha256Of: (text) => `hash of ${text}`,
  }).map(({ path, what }) => `${path} ${what}`);

describe('success cases', () => {
  describe('refusalsOf', () => {
    it.each([
      ['an unchanged file', { [SUITE]: 'a' }, { [SUITE]: 'a' }],
      ['a new file', { [SUITE]: 'a' }, { [SUITE]: 'a', [GOLDEN]: '{}' }],
      ['one closed gap of two', { [SUITE]: OPEN_GAP }, { [SUITE]: OPEN_GAP.replace('.fails', '') }],
      ['every gap closed', { [SUITE]: OPEN_GAP }, { [SUITE]: OPEN_GAP.replaceAll('.fails', '') }],
    ])('accepts %s', (_label, base, head) => {
      // ARRANGE
      // ACT
      const actual = refused(base, head);
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts the change whose content the approval names', () => {
      // ARRANGE
      const approval = { path: GOLDEN, sha256: 'hash of 2', approvedIn: TICKET };
      // ACT
      const actual = refused({ [GOLDEN]: '1' }, { [GOLDEN]: '2' }, [approval]);
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});

describe('failure cases', () => {
  describe('refusalsOf', () => {
    it.each<[string, [Suites, Suites], string]>([
      ['another expected value', [{ [SUITE]: 'expect(a).toBe(1)' }, { [SUITE]: 'expect(a).toBe(2)' }], 'changed'],
      ['a new gap mark', [{ [SUITE]: `it('a')` }, { [SUITE]: `it.fails('a')` }], 'changed'],
      ['a removed assertion', [{ [SUITE]: 'expect(a).toBe(1);\nrun();' }, { [SUITE]: 'run();' }], 'changed'],
      ['a space in an expected text', [{ [SUITE]: `toBe('a b')` }, { [SUITE]: `toBe('ab')` }], 'changed'],
      ['a deleted file', [{ [SUITE]: 'a' }, {}], 'removed'],
      ['a moved and changed file', [{ [SUITE]: 'a' }, { 'packages/pool/acceptance/pool.test.ts': 'b' }], 'removed'],
    ])('refuses %s', (_label, files, what) => {
      // ARRANGE
      const [base, head] = files;
      const expected = [`${SUITE} ${what}`];
      // ACT
      const actual = refused(base, head);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it('refuses another expected value beside a closed gap', () => {
      // ARRANGE
      const head = OPEN_GAP.replace('.fails', '').replace('toBe(2)', 'toBe(1)');
      // ACT
      const actual = refused({ [SUITE]: OPEN_GAP }, { [SUITE]: head });
      // ASSERT
      expect(actual).toEqual([`${SUITE} changed`]);
    });

    it('refuses a test that moved away from its expected file', () => {
      // ARRANGE
      const base = { [SUITE]: 'a', [GOLDEN]: '1' };
      const head = {
        [GOLDEN]: '1',
        'packages/pool/acceptance/pool.test.ts': 'a',
        'packages/pool/acceptance/expected/pool.json': '2',
      };
      // ACT
      const actual = refused(base, head);
      // ASSERT
      expect(actual).toEqual([`${SUITE} removed`]);
    });

    it('refuses an assertion that became part of a comment', () => {
      // ARRANGE
      const base = `it.fails('a', () => {\n  // ASSERT\n  expect(1).toBe(2);\n});\n`;
      const head = `it('a', () => {\n  // ASSERT expect(1).toBe(2);\n});\n`;
      // ACT
      const actual = refused({ [SUITE]: base }, { [SUITE]: head });
      // ASSERT
      expect(actual).toEqual([`${SUITE} changed`]);
    });

    it('refuses a change made after the approval', () => {
      // ARRANGE
      const approval = { path: GOLDEN, sha256: 'hash of 2', approvedIn: TICKET };
      // ACT
      const actual = refused({ [GOLDEN]: '1' }, { [GOLDEN]: '3' }, [approval]);
      // ASSERT
      expect(actual).toEqual([`${GOLDEN} changed`]);
    });
  });

  describe('newApprovals', () => {
    it('drops an approval that the target branch already holds, so it allows no way back', () => {
      // ARRANGE
      const used = { path: GOLDEN, sha256: 'hash of 2', approvedIn: TICKET };
      const fresh = { path: SUITE, sha256: 'removed', approvedIn: TICKET };
      // ACT
      const actual = newApprovals([used], [used, fresh]);
      // ASSERT
      expect(actual).toEqual([fresh]);
    });
  });

  describe('approvalsOf', () => {
    it('refuses an approval that links no issue or pull request of this repository', () => {
      // ARRANGE
      const raw = [{ path: GOLDEN, sha256: 'x', approvedIn: 'the Maintainer said so' }];
      // ACT
      const act = () => approvalsOf(raw);
      // ASSERT
      expect(act).toThrow('approvedIn must link');
    });
  });
});

describe('edge cases', () => {
  describe('isAcceptanceFile', () => {
    it.each([
      ['packages/markdown/fixtures/conformance/indexes/expected-check.json', true],
      ['tooling/gate/acceptance/support/project.ts', true],
      ['packages/init/fixtures/inits/a.json', false],
      ['packages/slots/src/acceptance/pool.ts', false],
    ])('locks %s: %s', (path, expected) => {
      // ARRANGE
      // ACT
      const actual = isAcceptanceFile(path);
      // ASSERT
      expect(actual).toBe(expected);
    });
  });

  describe('refusalsOf', () => {
    it('accepts a closed gap that the formatter then put on other lines', () => {
      // ARRANGE
      const base = `it.fails(\n  'a name',\n  () => {},\n);\n`;
      const head = `it('a name', () => {});\n`;
      // ACT
      const actual = refused({ [SUITE]: base }, { [SUITE]: head });
      // ASSERT
      expect(actual).toEqual([]);
    });

    it('accepts a file that moved with its package and kept its text', () => {
      // ARRANGE
      const moved = 'packages/pool/acceptance/pool.test.ts';
      // ACT
      const actual = refused({ [SUITE]: 'a' }, { [moved]: 'a' });
      // ASSERT
      expect(actual).toEqual([]);
    });
  });
});
