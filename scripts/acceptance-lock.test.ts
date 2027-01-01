import { describe, expect, it } from 'vitest';

import {
  type Approval,
  approvalsOf,
  type Files,
  isAcceptanceFile,
  newApprovals,
  refusalsOf,
} from './acceptance-lock.ts';

const SUITE = 'packages/slots/acceptance/pool.test.ts';
const GOLDEN = 'packages/slots/acceptance/expected/pool.json';
const TICKET = 'https://github.com/hancrafted/cli/issues/98';
const OPEN_GAP = `it.fails('a', () => {\n  expect(1).toBe(2);\n});\nit.fails('b', () => {});\n`;

type Suites = Record<string, string>;

const CASE = 'packages/slots/acceptance/cases/failure/full';
const PROJECT = 'packages/slots/acceptance/projects/pool';
const ANSWERS = 'packages/slots/fixtures/conformance/full';

const asText = (files: Suites): Files =>
  new Map(Object.entries(files).map(([path, text]) => [path, { kind: 'text', text }]));

const refused = (base: Suites, head: Suites, approvals: Approval[] = []) =>
  refusalsOf({
    base: asText(base),
    head: asText(head),
    approvals,
    sha256Of: (text) => `hash of ${text}`,
  }).map(({ path, what }) => `${path} ${what}`);

describe('success cases', () => {
  describe('refusalsOf', () => {
    it.each([
      ['an unchanged file', { [SUITE]: 'a' }, { [SUITE]: 'a' }],
      ['a new file', { [SUITE]: 'a' }, { [SUITE]: 'a', [GOLDEN]: '{}' }],
      ['a new case', { [`${CASE}/case.yaml`]: 'a' }, { [`${CASE}/case.yaml`]: 'a', [`${CASE}-now/case.yaml`]: 'b' }],
      [
        'a new conformance case in a group that exists',
        { [`${ANSWERS}/one/expected-check.json`]: 'a' },
        { [`${ANSWERS}/one/expected-check.json`]: 'a', [`${ANSWERS}/two/expected-check.json`]: 'b' },
      ],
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
      [
        'a moved suite that names another folder',
        [
          { [SUITE]: 'packages/slots/acceptance' },
          { 'packages/pool/acceptance/pool.test.ts': 'packages/a/acceptance' },
        ],
        'removed',
      ],
      [
        'a moved suite that changes the path of another suite',
        [
          { [SUITE]: 'a/packages/slots/acceptance' },
          { 'packages/pool/acceptance/pool.test.ts': 'a/packages/pool/acceptance' },
        ],
        'removed',
      ],
      [
        'a moved suite that changes only one of its own paths',
        [
          { [SUITE]: `'packages/slots/acceptance' 'packages/slots/acceptance'` },
          { 'packages/pool/acceptance/pool.test.ts': `'packages/pool/acceptance' 'packages/slots/acceptance'` },
        ],
        'removed',
      ],
      [
        'a moved suite with its new path and another value',
        [
          { [SUITE]: `'packages/slots/acceptance' 1` },
          { 'packages/pool/acceptance/pool.test.ts': `'packages/pool/acceptance' 2` },
        ],
        'removed',
      ],
      ...['-old', '+old', '~old', ' copy', '2', 'é', '${x}'].map((end): [string, [Suites, Suites], string] => [
        `a moved suite that changes the path of a folder that ends with ${end}`,
        [
          { [SUITE]: `packages/slots/acceptance${end}/a` },
          { 'packages/pool/acceptance/pool.test.ts': `packages/pool/acceptance${end}/a` },
        ],
        'removed',
      ]),
      [
        'a new path in a suite that did not move',
        [{ [SUITE]: 'packages/slots/acceptance' }, { [SUITE]: 'packages/pool/acceptance' }],
        'changed',
      ],
    ])('refuses %s', (_label, files, what) => {
      // ARRANGE
      const [base, head] = files;
      const expected = [`${SUITE} ${what}`];
      // ACT
      const actual = refused(base, head);
      // ASSERT
      expect(actual).toEqual(expected);
    });

    it.each([
      ['a case', `${CASE}/case.yaml`, `${CASE}/output/a.txt`],
      ['a shared project', `${PROJECT}/files/a.txt`, `${PROJECT}/files/b.txt`],
      ['a conformance case', `${ANSWERS}/expected-check.json`, `${ANSWERS}/docs/a.md`],
    ])('refuses a new file in %s that exists', (_label, old, added) => {
      // ARRANGE
      const base = { [old]: 'a' };
      // ACT
      const actual = refused(base, { ...base, [added]: 'b' });
      // ASSERT
      expect(actual).toEqual([`${added} added`]);
    });

    it.each([
      ['another expected value beside the move', { 'packages/pool/acceptance/cases/failure/full/case.yaml': 'b' }],
      [
        'a move to a folder that no lane runs',
        { 'packages/pool/fixtures/conformance/cases/failure/full/case.yaml': 'a' },
      ],
    ])('refuses %s', (_label, head) => {
      // ARRANGE
      const path = `${CASE}/case.yaml`;
      // ACT
      const actual = refused({ [path]: 'a' }, head);
      // ASSERT
      expect(actual).toEqual([`${path} removed`]);
    });

    it('refuses a second suite that merges into the new folder of the first', () => {
      // ARRANGE
      const second = 'packages/queue/acceptance/pool.test.ts';
      const base = { [SUITE]: `'packages/slots/acceptance'`, [second]: `'packages/queue/acceptance'` };
      // ACT
      const actual = refused(base, { 'packages/pool/acceptance/pool.test.ts': `'packages/pool/acceptance'` });
      // ASSERT
      expect(actual).toEqual([`${second} removed`]);
    });

    it('refuses a moved program that is no longer executable while it names its new folder', () => {
      // ARRANGE
      const base: Files = new Map([[SUITE, { kind: 'executable', text: `'packages/slots/acceptance'` }]]);
      const head = asText({ 'packages/pool/acceptance/pool.test.ts': `'packages/pool/acceptance'` });
      // ACT
      const actual = refusalsOf({ base, head, approvals: [], sha256Of: (text) => text });
      // ASSERT
      expect(actual).toEqual([{ path: SUITE, what: 'removed', sha256: 'removed' }]);
    });

    it('refuses a closed gap in the test file of a fixture', () => {
      // ARRANGE
      const path = `${PROJECT}/files/pool.test.ts`;
      // ACT
      const actual = refused({ [path]: OPEN_GAP }, { [path]: OPEN_GAP.replace('.fails', '') });
      // ASSERT
      expect(actual).toEqual([`${path} changed`]);
    });

    it('refuses a new file in a case that moves with its suite', () => {
      // ARRANGE
      const moved = 'packages/pool/acceptance/cases/failure/full';
      // ACT
      const actual = refused(
        { [`${CASE}/case.yaml`]: 'a' },
        { [`${moved}/case.yaml`]: 'a', [`${moved}/stderr.txt`]: 'b' },
      );
      // ASSERT
      expect(actual).toEqual([`${moved}/stderr.txt added`]);
    });

    it('refuses another expected value beside a closed gap', () => {
      // ARRANGE
      const head = OPEN_GAP.replace('.fails', '').replace('toBe(2)', 'toBe(1)');
      // ACT
      const actual = refused({ [SUITE]: OPEN_GAP }, { [SUITE]: head });
      // ASSERT
      expect(actual).toEqual([`${SUITE} changed`]);
    });

    it.each([
      ['single quotes', `'it.fails'`, `'it'`],
      ['double quotes', `"test.fails"`, `"test"`],
      ['a template', '`it.fails(1)`', '`it(1)`'],
      ['a pattern', '/it.fails(1)/', '/it(1)/'],
    ])('refuses an expected text in %s that loses the word .fails', (_name, expected, changed) => {
      // ARRANGE
      const suiteWith = (call: string, text: string) => ({
        [SUITE]: `${call}('a', () => {\n  expect(1).toBe(${text});\n});\n`,
      });
      // ACT
      const alone = refused(suiteWith('it', expected), suiteWith('it', changed));
      const besideClosedGap = refused(suiteWith('it.fails', expected), suiteWith('it', changed));
      // ASSERT
      expect(alone).toEqual([`${SUITE} changed`]);
      expect(besideClosedGap).toEqual([`${SUITE} changed`]);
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

    it.each([
      ['a premature return', 'return expect(value()).toBe(1);', 'return\n    expect(value()).toBe(1);'],
      ['a changed pattern', 'expect(value()).toMatch(/a b/);', 'expect(value()).toMatch(/ab/);'],
      ['a different name', 'return value;', 'returnvalue;'],
    ])('refuses %s beside a closed gap', (_reason, before, after) => {
      // ARRANGE
      const base = `it.fails('a', () => {\n  ${before}\n});\n`;
      const head = `it('a', () => {\n  ${after}\n});\n`;
      // ACT
      const actual = refused({ [SUITE]: base }, { [SUITE]: head });
      // ASSERT
      expect(actual).toEqual([`${SUITE} changed`]);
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

    it.each([
      ['inside a block', `describe('d', () => {\n  it.fails('a', () => {});\n});\n`],
      ['with a table of values', `it.fails.each([1])('a', () => {});\n`],
      ['after a comment', `// ARRANGE\nit.fails('a', () => {});\n`],
      ['inside a loop', `[1].forEach(() => it.fails('a', () => {}));\n`],
      ['whose expected text holds the same words', `it.fails('a', () => {\n  expect(1).toBe('it.fails');\n});\n`],
    ])('accepts a closed gap %s', (_name, base) => {
      // ARRANGE
      const head = base.replace('.fails', '');
      // ACT
      const actual = refused({ [SUITE]: base }, { [SUITE]: head });
      // ASSERT
      expect(actual).toEqual([]);
    });

    it.each([
      ['in a test file', `casesOf('packages/slots/acceptance')`, `casesOf('packages/pool/acceptance')`],
      ['before a file name', 'sh: packages/slots/acceptance/support/a.sh', 'sh: packages/pool/acceptance/support/a.sh'],
      [
        'beside a closed gap',
        `it.fails('a', () => run('packages/slots/acceptance'))`,
        `it('a', () => run('packages/pool/acceptance'))`,
      ],
    ])('accepts a moved suite that names its new folder %s', (_label, base, head) => {
      // ARRANGE
      const moved = 'packages/pool/acceptance/pool.test.ts';
      // ACT
      const actual = refused({ [SUITE]: base }, { [moved]: head });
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
