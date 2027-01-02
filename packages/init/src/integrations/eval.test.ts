import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { pathToFileURL } from 'node:url';

import { nodePorts, sourceTreeRoot, treeAssets } from '@hancrafted/host';
import type { AbsolutePath, ProcessRequest } from '@hancrafted/kernel';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { Action, Answers } from '../plan/plan.types.ts';
import { recordingPorts, runHarness } from '../testing.ts';
import { PROMPTFOO_VERSION } from './eval.pure.ts';

const EVAL: Answers = { integrations: ['evals', 'knip', 'fallow', 'oxfmt', 'verify'] };

const treeRoot = sourceTreeRoot();

const assets = treeAssets(treeRoot);

let cwd: AbsolutePath;

let calls: ProcessRequest[];

beforeEach(() => {
  cwd = mkdtempSync(join(tmpdir(), 'harness-eval-')) as AbsolutePath;
  calls = [];
});

afterEach(() => {
  rmSync(cwd, { recursive: true, force: true });
});

const run = (answers: Answers = EVAL) => runHarness(recordingPorts(nodePorts(assets), calls), answers, { cwd });

const read = (relative: string): string => readFileSync(join(cwd, relative), 'utf8');

const json = (relative: string) => JSON.parse(read(relative)) as Record<string, unknown>;

const writes = (actions: Action[]) => actions.filter((action) => action.kind === 'writeFile');

const installs = (): string[] => calls.filter((call) => call.args.includes('--save-dev')).flatMap((call) => call.args);

const kitSource = (relative: string): string =>
  readFileSync(join(treeRoot, 'packages/evals/evals/harness', relative), 'utf8');

const EXAMPLE_EVAL = 'evals/skills/example';

const EXAMPLE_GRADER = `${EXAMPLE_EVAL}/graders/code/echoes-the-message`;

interface ExampleCase {
  description: string;
  vars: Record<string, string>;
  assert: { type: string; value: string; weight?: number; config: { text: string } }[];
  metadata: { id: string; suite: string; why: string };
}

type ExampleGrader = (
  output: string,
  context: { config?: { text: string }; metadata?: unknown },
) => { pass: boolean; reason: string };

const exampleGrader = async (): Promise<ExampleGrader> =>
  ((await import(pathToFileURL(join(cwd, EXAMPLE_GRADER, 'grade.ts')).href)) as { default: ExampleGrader }).default;

const exampleCases = (): ExampleCase[] =>
  JSON.parse(read(`${EXAMPLE_EVAL}/cases/example/example.json`)) as ExampleCase[];

const KIT_FILES = [
  'graders/grader.types.ts',
  'graders/verdict.pure.ts',
  'graders/code/ends-with-line-containing/grade.ts',
  'graders/code/ends-with-line-containing/grade.test.ts',
  'graders/code/ends-with-line-containing/examples/marks-an-earlier-line.md',
  'graders/code/ends-with-line-containing/examples/marks-the-last-line.md',
  'guards.pure.ts',
  'metadata.pure.ts',
  'tool-call.types.ts',
  'human-rating.md',
];

describe('success cases', () => {
  describe('evals', () => {
    it('installs promptfoo at the version the harness is built against and adds an eval script', async () => {
      // ARRANGE
      const pinned = `promptfoo@${PROMPTFOO_VERSION}`;

      // ACT
      await run();

      // ASSERT
      expect(installs()).toContain(pinned);
      expect((json('package.json').scripts as Record<string, string>).eval).toBe('hancrafted evals');
    });

    it('makes tsc cover the graders and skill scripts, so a type error there fails the adopter', async () => {
      // ARRANGE
      const covered = ['src', '*.ts', '*.mts', 'evals', 'skills'];

      // ACT
      await run();

      // ASSERT
      expect(json('tsconfig.json').include).toEqual(covered);
    });

    it('ignores the eval outputs, so a run leaves the tree clean', async () => {
      // ARRANGE
      const ignored = ['evals/.promptfoo/', 'evals/skills/*/results/'];

      // ACT
      await run();

      // ASSERT
      const lines = read('.gitignore').split('\n');
      expect(lines).toEqual(expect.arrayContaining(ignored));
    });

    it.each(KIT_FILES)('renders the kit file %s byte for byte from the one in the eval harness', async (file) => {
      // ARRANGE
      const source = kitSource(file);

      // ACT
      await run();

      // ASSERT
      expect(read(`evals/harness/${file}`)).toBe(source);
    });

    it('scaffolds skills/ and evals/skills/ with an example skill, a suite and a grader that imports the kit', async () => {
      // ARRANGE
      const scaffold = [
        'skills/example/SKILL.md',
        'evals/skills/example/promptfooconfig.yaml',
        'evals/skills/example/cases/example/example.json',
        'evals/skills/example/graders/code/echoes-the-message/grade.ts',
        'evals/skills/example/graders/code/echoes-the-message/grade.test.ts',
      ];

      // ACT
      await run();

      // ASSERT
      expect(scaffold.filter((file) => !existsSync(join(cwd, file)))).toEqual([]);
      expect(read(scaffold[3] ?? '')).toContain("'../../../../../harness/graders/verdict.pure.ts'");
      expect(read(scaffold[1] ?? '')).toContain('id: hancrafted:provider');
    });

    it('gives the example skill the config that the sample skill of the eval kit ships', async () => {
      // ARRANGE
      const sample = 'packages/evals/evals/harness/testing/skills/sample-skill/hancrafted.config.yaml';
      const shipped = readFileSync(join(treeRoot, sample), 'utf8');

      // ACT
      await run();

      // ASSERT
      expect(read('skills/example/hancrafted.config.yaml')).toBe(shipped);
    });

    it('gives the example grader examples its test names in full, each graded as a reader expects', async () => {
      // ARRANGE
      const expected = {
        'says-the-message.md': true,
        'says-something-else.md': false,
        'says-the-message-in-capitals.md': false,
      };
      const config = { text: 'say hello' };

      // ACT
      await run();
      const grade = await exampleGrader();
      const examples = readdirSync(join(cwd, EXAMPLE_GRADER, 'examples')).sort();
      const verdicts = Object.fromEntries(
        examples.map((name) => [name, grade(read(`${EXAMPLE_GRADER}/examples/${name}`), { config }).pass]),
      );

      // ASSERT
      expect(verdicts).toEqual(expected);
      const test = read(`${EXAMPLE_GRADER}/grade.test.ts`);
      expect(examples.filter((name) => !test.includes(`'${name}'`))).toEqual([]);
    });

    it('proves the example case on a known-good round it passes and a known-bad round it fails', async () => {
      // ARRANGE
      const proofFolder = `${EXAMPLE_EVAL}/cases/example/proof`;
      const rounds = { good: 'EX01.good.md', bad: 'EX01.bad.md' };

      // ACT
      await run();
      const grade = await exampleGrader();
      const proof = JSON.parse(read(`${proofFolder}/proof.json`)) as Record<string, { good: string; bad: string }>;
      const [assertion] = exampleCases()[0]?.assert ?? [];
      const verdictOn = (round: string) => grade(read(`${proofFolder}/${round}`), { config: assertion?.config }).pass;

      // ASSERT
      expect(proof).toEqual({ EX01: rounds });
      expect(verdictOn(rounds.good)).toBe(true);
      expect(verdictOn(rounds.bad)).toBe(false);
    });

    it('lays out the example eval with only eval parts, a case file named for its suite and proof one level down', async () => {
      // ARRANGE
      const parts = ['cases', 'graders', 'promptfooconfig.yaml'];
      const suite = ['example.json', 'proof'];
      const graderFiles = ['examples', 'grade.test.ts', 'grade.ts'];
      const suites = ['example'];
      const graders = ['echoes-the-message'];

      // ACT
      await run();
      const listing = (relative: string) => readdirSync(join(cwd, relative)).sort();

      // ASSERT
      expect(listing(EXAMPLE_EVAL)).toEqual(parts);
      expect(listing(`${EXAMPLE_EVAL}/cases`)).toEqual(suites);
      expect(listing(`${EXAMPLE_EVAL}/cases/example`)).toEqual(suite);
      expect(listing(`${EXAMPLE_EVAL}/graders/code`)).toEqual(graders);
      expect(listing(EXAMPLE_GRADER)).toEqual(graderFiles);
    });

    it('gives the example case a stable ID, a one-sentence reason and an assertion that can fail', async () => {
      // ARRANGE
      const idPattern = /^[A-Z]{2,4}[0-9]{2}$/;
      const secondSentence = /[.!?]\s+\S/;
      const proofWords = ['"proof"', 'labeled-outputs', 'examples/', '/proof/'];
      const reasonLimit = 200;
      const suite = 'example';

      // ACT
      await run();
      const cases = exampleCases();
      const text = read(`${EXAMPLE_EVAL}/cases/example/example.json`);

      // ASSERT
      expect(cases).not.toEqual([]);
      for (const { description, metadata, assert } of cases) {
        expect(metadata.id).toMatch(idPattern);
        expect(description.startsWith(`${metadata.id} · `)).toBe(true);
        expect(metadata.suite).toBe(suite);
        expect(metadata.why.trim()).not.toBe('');
        expect(metadata.why.length).toBeLessThanOrEqual(reasonLimit);
        expect(metadata.why).not.toMatch(secondSentence);
        expect(metadata.why.split('\n')).toHaveLength(1);
        expect(assert.filter(({ weight }) => weight === 0)).toEqual([]);
      }
      expect(proofWords.filter((word) => text.includes(word))).toEqual([]);
    });

    it('titles every example grader test as a pass or a fail, and shows both', async () => {
      // ARRANGE
      const title = /\bit\('([^']*)'/g;
      const openings = ['passes when ', 'fails when '];

      // ACT
      await run();
      const titles = [...read(`${EXAMPLE_GRADER}/grade.test.ts`).matchAll(title)].map((match) => match[1] ?? '');

      // ASSERT
      expect(titles.filter((name) => !openings.some((opening) => name.startsWith(opening)))).toEqual([]);
      expect(openings.filter((opening) => !titles.some((name) => name.startsWith(opening)))).toEqual([]);
    });

    it('puts the example case where the suite config globs its tests, in cases/<suite>/<suite>.json', async () => {
      // ARRANGE
      const config = 'evals/skills/example/promptfooconfig.yaml';
      const caseFile = 'evals/skills/example/cases/example/example.json';

      // ACT
      await run();

      // ASSERT
      expect(read(config)).toContain('tests: file://cases/*/*.json');
      expect(existsSync(join(cwd, caseFile))).toBe(true);
    });

    it('lets fallow accept evals/ and skills/ and the kit, and knip accept promptfoo and the binary', async () => {
      // ARRANGE
      const expected = ['evals/**', 'skills/**'];

      // ACT
      await run();

      // ASSERT
      const fallow = json('.fallowrc.json') as {
        entry: string[];
        ignoreBinaries: string[];
        boundaries: { coverage: { allowUnmatched: string[] } };
      };
      const knip = json('knip.json') as { ignoreDependencies: string[]; ignoreBinaries: string[] };
      expect(fallow.boundaries.coverage.allowUnmatched).toEqual(expect.arrayContaining(expected));
      expect(fallow.entry).toContain('evals/harness/**/*.ts');
      expect(fallow.ignoreBinaries).toContain('hancrafted');
      expect(knip.ignoreDependencies).toContain('promptfoo');
    });

    it('passes the project’s own format check on everything it generated', async () => {
      // ARRANGE
      const oxfmt = join(treeRoot, 'node_modules/.bin/oxfmt');

      // ACT
      await run();
      const checked = spawnSync(oxfmt, ['--check', '.'], { cwd, encoding: 'utf8' });

      // ASSERT
      expect(checked.stdout + checked.stderr).toContain('All matched files use the correct format');
      expect(checked.status).toBe(0);
    });
  });
});

describe('failure cases', () => {
  describe('evals', () => {
    it('adds none of it when the integration is not chosen', async () => {
      // ARRANGE
      const without: Answers = { integrations: ['knip', 'fallow', 'verify'] };

      // ACT
      await run(without);

      // ASSERT
      expect(existsSync(join(cwd, 'evals'))).toBe(false);
      expect(installs()).not.toContain(`promptfoo@${PROMPTFOO_VERSION}`);
      expect(json('knip.json').ignoreDependencies).not.toContain('promptfoo');
      expect(read('.fallowrc.json')).not.toContain('evals/**');
    });

    it('leaves tsc on src alone when the integration is not chosen', async () => {
      // ARRANGE
      const without: Answers = { integrations: ['knip', 'fallow', 'verify'] };

      // ACT
      await run(without);

      // ASSERT
      expect(json('tsconfig.json').include).toEqual(['src', '*.ts', '*.mts']);
    });
  });
});

describe('edge cases', () => {
  describe('evals', () => {
    it('ignores the hancrafted binary in fallow and knip when eval is the only integration that calls it', async () => {
      // ARRANGE
      const alone: Answers = { integrations: ['evals', 'knip', 'fallow'] };

      // ACT
      await run(alone);

      // ASSERT
      expect(json('.fallowrc.json').ignoreBinaries).toEqual(['hancrafted']);
      expect(json('knip.json').ignoreBinaries).toEqual(['hancrafted']);
    });

    it('writes the kit as tool-owned files and the example suite as seeded ones', async () => {
      // ARRANGE
      const owned = (path: string) => path.startsWith('evals/harness/');

      // ACT
      const { actions } = await run();

      // ASSERT
      const kit = writes(actions).filter((action) => owned(action.path));
      const seeded = writes(actions).filter((action) => !owned(action.path) && action.path.includes('example'));
      expect(kit.length).toBe(KIT_FILES.length + 1);
      expect(kit.every((action) => action.overwrite)).toBe(true);
      expect(seeded.length).toBe(12);
      expect(seeded.every((action) => !action.overwrite)).toBe(true);
    });

    it('keeps kit imports local except for file reads, paths and Vitest in grader tests', () => {
      // ARRANGE
      const specifier = /(?:from\s+|import\s*[(]?\s*)['"]([^'"]+)['"]/g;
      const graderTestImports = new Set(['node:fs', 'node:path', 'vitest']);

      // ACT
      const imports = KIT_FILES.filter((file) => file.endsWith('.ts')).flatMap((file) =>
        [...kitSource(file).matchAll(specifier)].map((match) => ({ file, from: match[1] ?? '' })),
      );

      const unsupported = imports.filter(({ file, from }) => {
        if (from.startsWith('.')) return !KIT_FILES.includes(posix.join(file, '..', from));
        return !file.endsWith('/grade.test.ts') || !graderTestImports.has(from);
      });

      // ASSERT
      expect(unsupported).toEqual([]);
    });
  });
});
