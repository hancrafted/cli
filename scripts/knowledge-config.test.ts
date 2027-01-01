import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';
import { parse, stringify } from 'yaml';

const ENTRY = 'packages/cli/src/main.ts';
const DOMAINS = ['markdown', 'slots', 'adr', 'init', 'verify', 'evals'].map((name) => `packages/${name}/docs/`);
const ROOTS = ['docs/', ...DOMAINS];
const COMMON = ['description', 'title', 'type'];
const KINDS = [
  { kind: 'product/', fields: COMMON, types: ['product'] },
  {
    kind: 'decision-records/',
    fields: [...COMMON, 'status', 'verified[].by', 'verified[].at'],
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

const VISION = '# Product Vision\n\n## Direction\n\nForward.\n\n## Tenets\n\n### PV-01 · Prove\n\nDo it.\n';
const cleanups: (() => void)[] = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

function checkOnly(config: unknown, path: string, text: string): { code: number | null; out: string } {
  const root = mkdtempSync(join(tmpdir(), 'knowledge-config-'));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  const configFile = join(root, 'markdown-harness.config.yaml');
  writeFileSync(configFile, stringify(config));
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
  const args = [ENTRY, 'markdown', 'check', '--root', root, '--config', configFile];
  const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  return { code: result.status, out: result.stdout };
}

const configAt = (path: string): Record<string, unknown> =>
  parse(readFileSync(path, 'utf8')) as Record<string, unknown>;

const checkVision = (text: string): { code: number | null; out: string } =>
  checkOnly(
    { 'body-structure': configAt('markdown-harness.config.yaml')['body-structure'] },
    'docs/vision/product.md',
    text,
  );

const recordWith = (approval: string): string =>
  `---\ntitle: Example\ndescription: An example.\ntype: product-decision\nstatus: accepted\n${approval}\n---\n\n# Example\n`;

const checkRecord = (text: string): { code: number | null; out: string } =>
  checkOnly(
    { frontmatter: configAt('markdown-harness.config.yaml')['frontmatter'] },
    'docs/decision-records/example.md',
    text,
  );

const checkAdr = (path: string, status: string): { code: number | null; out: string } =>
  checkOnly(configAt('.archgate/markdown-harness.config.yaml'), path, `---\ntype: adr\n${status}---\n\n# Decision\n`);

const FOUNDATION_PATHS = [
  'AGENTS.md',
  'docs/vision/information-architecture.md',
  'docs/vision/principles.md',
  'docs/vision/product.md',
  'docs/vision/software-architecture.md',
];
const VERIFIED = 'verified: [{ by: "human:hancrafted", at: 2026-12-29T09:08:07Z }]';
const STALE_AFTER = 'stale_after: 2027-02-01T00:00:00Z';

const foundationText = (path: string, lines: readonly string[]): string => {
  const own = path === 'AGENTS.md' ? [] : ['title: Example', 'description: An example.', 'type: vision'];
  return `---\n${[...own, ...lines].join('\n')}\n---\n\n# Example\n`;
};

const checkFoundation = (path: string, lines: readonly string[]): { code: number | null; out: string } =>
  checkOnly(
    { frontmatter: configAt('markdown-harness.config.yaml')['frontmatter'] },
    path,
    foundationText(path, lines),
  );

const FOUNDATION_FAULTS = [
  { name: 'no verified', lines: [STALE_AFTER], field: 'verified' },
  { name: 'an empty verified list', lines: ['verified: []', STALE_AFTER], field: 'verified' },
  { name: 'no stale_after', lines: [VERIFIED], field: 'stale_after' },
  {
    name: 'a stale_after that is only a word',
    lines: [VERIFIED, 'stale_after: someday'],
    field: 'stale_after',
  },
  {
    name: 'no person',
    lines: ['verified: [{ at: 2026-12-29T09:08:07Z }]', STALE_AFTER],
    field: 'verified[0].by',
  },
  {
    name: 'an agent',
    lines: ['verified: [{ by: "agent:builder", at: 2026-12-29T09:08:07Z }]', STALE_AFTER],
    field: 'verified[0].by',
  },
  {
    name: 'another person than the Maintainer',
    lines: ['verified: [{ by: "human:han", at: 2026-12-29T09:08:07Z }]', STALE_AFTER],
    field: 'verified[0].by',
  },
  { name: 'no time', lines: ['verified: [{ by: "human:hancrafted" }]', STALE_AFTER], field: 'verified[0].at' },
  {
    name: 'a time that is only a word',
    lines: ['verified: [{ by: "human:hancrafted", at: today }]', STALE_AFTER],
    field: 'verified[0].at',
  },
];

const CASES = ROOTS.flatMap((root) => KINDS.map((row) => ({ ...row, folder: `${root}${row.kind}` })));

describe('success cases', () => {
  describe('the root markdown-harness.config.yaml', () => {
    it.each(['PV-01 · Prove', 'SA-12 · Split', 'IA-07 · Point'])('accepts the tenet heading %s', (heading) => {
      // ARRANGE
      const text = VISION.replace('PV-01 · Prove', heading);
      // ACT
      const actual = checkVision(text);
      // ASSERT
      expect(actual.code).toBe(0);
    });

    it.each(CASES)('requires the fields of a new document in $folder', ({ folder, fields, types }) => {
      // ARRANGE
      const path = `${folder}not-written-yet.md`;
      // ACT
      const [answer] = query([path]);
      // ASSERT
      expect(requiredIn(answer)).toEqual(fields.toSorted());
      expect(allowedIn(answer, 'type')).toEqual(types);
    });

    it.each([...ROOTS, ...CASES.map(({ folder }) => folder)])(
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

    it.each([
      ['no approval', ''],
      ['the approval of a person', 'verified: [{ by: "human:han", at: 2026-12-29T09:08:07Z }]'],
    ])('accepts a decision record with %s', (_name, approval) => {
      // ARRANGE
      const text = recordWith(approval);
      // ACT
      const actual = checkRecord(text);
      // ASSERT
      expect(actual.code).toBe(0);
    });
  });

  describe('the foundation documents of the root markdown-harness.config.yaml', () => {
    it.each(FOUNDATION_PATHS)('accepts %s with a verification of the Maintainer and a stale_after', (path) => {
      // ARRANGE
      const lines = [VERIFIED, STALE_AFTER];
      // ACT
      const actual = checkFoundation(path, lines);
      // ASSERT
      expect(actual.code).toBe(0);
      expect(actual.out).toContain('"governedFiles": 1');
    });
  });

  describe('.archgate/markdown-harness.config.yaml', () => {
    it.each(['', 'status: accepted\n'])('accepts an ADR with the status line "%s"', (status) => {
      // ARRANGE
      const path = 'adrs/ARCH-001-example.md';
      // ACT
      const actual = checkAdr(path, status);
      // ASSERT
      expect(actual.code).toBe(0);
      expect(actual.out).toContain('"governedFiles": 1');
    });
  });
});

describe('failure cases', () => {
  describe('the index of all ADRs', () => {
    it.each(COMMON)('needs a %s', (field) => {
      // ARRANGE
      const text = readFileSync('.archgate/index.md', 'utf8').replace(new RegExp(`^${field}: .*\n`, 'm'), '');
      // ACT
      const actual = checkOnly(configAt('.archgate/markdown-harness.config.yaml'), 'index.md', text);
      // ASSERT
      expect(actual.code).toBe(1);
      expect(actual.out).toContain('index.md');
    });
  });

  describe('the root markdown-harness.config.yaml', () => {
    it.each([
      ['no ID', 'Prove'],
      ['no middle dot', 'PV-01 Prove'],
      ['an unknown prefix', 'XX-01 · Prove'],
      ['a one-digit number', 'PV-1 · Prove'],
      ['no name', 'PV-01 ·'],
    ])('refuses a tenet heading with %s and names the vision', (_name, heading) => {
      // ARRANGE
      const text = VISION.replace('PV-01 · Prove', heading);
      const path = 'docs/vision/product.md';
      // ACT
      const actual = checkVision(text);
      // ASSERT
      expect(actual.code).toBe(1);
      expect(actual.out).toContain(path);
    });

    it.each(ROOTS)('allows a decision record in %s only the status of one that holds today', (root) => {
      // ARRANGE
      const path = `${root}decision-records/not-written-yet.md`;
      // ACT
      const [answer] = query([path]);
      // ASSERT
      expect(allowedIn(answer, 'status')).toEqual(['accepted']);
    });

    it.each([
      ['an empty list', 'verified: []', 'verified'],
      ['no person', 'verified: [{ at: 2026-12-29T09:08:07Z }]', 'verified[0].by'],
      ['an agent', 'verified: [{ by: "agent:builder", at: 2026-12-29T09:08:07Z }]', 'verified[0].by'],
      ['no time', 'verified: [{ by: "human:han" }]', 'verified[0].at'],
      ['a time that is only a word', 'verified: [{ by: "human:han", at: today }]', 'verified[0].at'],
    ])('refuses a decision record whose approval has %s and names the field', (_name, approval, field) => {
      // ARRANGE
      const text = recordWith(approval);
      // ACT
      const actual = checkRecord(text);
      // ASSERT
      expect(actual.code).toBe(1);
      expect(actual.out).toContain(`"${field}"`);
    });
  });

  describe('the foundation documents of the root markdown-harness.config.yaml', () => {
    it.each(FOUNDATION_PATHS.flatMap((path) => FOUNDATION_FAULTS.map((fault) => ({ path, ...fault }))))(
      'refuses $path with $name and names the field',
      ({ path, lines, field }) => {
        // ARRANGE
        const expectedPath = path;
        // ACT
        const actual = checkFoundation(path, lines);
        // ASSERT
        expect(actual.code).toBe(1);
        expect(actual.out).toContain(expectedPath);
        expect(actual.out).toContain(`"${field}"`);
      },
    );
  });

  describe('.archgate/markdown-harness.config.yaml', () => {
    it.each(['superseded', 'obsolete', 'deprecated', 'proposed'])(
      'refuses an ADR that is %s and names it',
      (status) => {
        // ARRANGE
        const path = 'adrs/ARCH-001-example.md';
        // ACT
        const actual = checkAdr(path, `status: ${status}\n`);
        // ASSERT
        expect(actual.code).toBe(1);
        expect(actual.out).toContain(path);
      },
    );
  });
});

describe('edge cases', () => {
  describe('the root markdown-harness.config.yaml', () => {
    it('does not ask a product document for a verification or a stale_after', () => {
      // ARRANGE
      const path = 'docs/product/example.md';
      const text = '---\ntitle: Example\ndescription: An example.\ntype: product\n---\n\n# Example\n';
      // ACT
      const actual = checkOnly({ frontmatter: configAt('markdown-harness.config.yaml')['frontmatter'] }, path, text);
      // ASSERT
      expect(actual.code).toBe(0);
    });

    it('does not ask the agent guide in a subfolder for a verification', () => {
      // ARRANGE
      const path = 'packages/example/AGENTS.md';
      // ACT
      const actual = checkOnly(
        { frontmatter: configAt('markdown-harness.config.yaml')['frontmatter'] },
        path,
        '# Guide\n',
      );
      // ASSERT
      expect(actual.out).not.toContain(path);
    });

    it('leaves a document outside the knowledge folders ungoverned', () => {
      // ARRANGE
      const paths = ['docs/agents/issue-tracker.md', 'README.md'];
      // ACT
      const actual = query(paths).map((answer) => answer.governance);
      // ASSERT
      expect(actual).toEqual(['invisible', 'invisible']);
    });
  });
});
