import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const ENTRY = 'packages/cli/src/main.ts';
const ROOTS = ['docs/', 'packages/slots/docs/'];
const COMMON = ['description', 'title', 'type'];
const KINDS = [
  { kind: 'product/', fields: COMMON, types: ['product'] },
  {
    kind: 'decision-records/',
    fields: [...COMMON, 'status'],
    types: ['product-decision', 'technical-decision'],
  },
  { kind: 'reports/', fields: [...COMMON, 'date'], types: ['report'] },
];

interface Field {
  readonly field: string;
  readonly presence?: string;
  readonly allowed?: readonly { readonly value: string }[];
}

interface Answer {
  readonly governance: string;
  readonly modules?: readonly { readonly requirements: { readonly fields: readonly Field[] } }[];
}

function query(paths: readonly string[]): Answer[] {
  const result = spawnSync(process.execPath, [ENTRY, 'markdown', 'query', '--batch', ...paths], { encoding: 'utf8' });
  return (JSON.parse(result.stdout) as { result: { results: Answer[] } }).result.results;
}

const fieldsOf = (answer: Answer | undefined): readonly Field[] => answer?.modules?.[0]?.requirements.fields ?? [];

const requiredIn = (answer: Answer | undefined): string[] =>
  fieldsOf(answer)
    .filter((field) => field.presence === 'required')
    .map((field) => field.field)
    .toSorted();

const allowedIn = (answer: Answer | undefined, name: string): string[] | undefined =>
  fieldsOf(answer)
    .find((field) => field.field === name)
    ?.allowed?.map((allowed) => allowed.value);

const CASES = ROOTS.flatMap((root) => KINDS.map((row) => ({ ...row, folder: `${root}${row.kind}` })));

describe('success cases', () => {
  describe('the root markdown-harness.config.yaml', () => {
    it.each(CASES)('requires the fields of a new document in $folder', ({ folder, fields, types }) => {
      // ARRANGE
      const path = `${folder}not-written-yet.md`;
      // ACT
      const [answer] = query([path]);
      // ASSERT
      expect(requiredIn(answer)).toEqual(fields.toSorted());
      expect(allowedIn(answer, 'type')).toEqual(types);
    });

    it.each(['packages/slots/docs/', ...CASES.map(({ folder }) => folder)])(
      'requires a title, a description and a type of the index of %s',
      (folder) => {
        // ARRANGE
        const path = `${folder}index.md`;
        // ACT
        const [answer] = query([path]);
        // ASSERT
        expect(requiredIn(answer)).toEqual(COMMON);
      },
    );
  });
});

describe('failure cases', () => {
  describe('the root markdown-harness.config.yaml', () => {
    it.each(ROOTS)('allows a decision record in %s only the status of one that holds today', (root) => {
      // ARRANGE
      const path = `${root}decision-records/not-written-yet.md`;
      // ACT
      const [answer] = query([path]);
      // ASSERT
      expect(allowedIn(answer, 'status')).toEqual(['accepted']);
    });
  });
});

describe('edge cases', () => {
  describe('the root markdown-harness.config.yaml', () => {
    it('leaves a document outside the knowledge folders ungoverned', () => {
      // ARRANGE
      const paths = ['docs/architecture/sketch.md', 'README.md'];
      // ACT
      const actual = query(paths).map((answer) => answer.governance);
      // ASSERT
      expect(actual).toEqual(['invisible', 'invisible']);
    });
  });
});
