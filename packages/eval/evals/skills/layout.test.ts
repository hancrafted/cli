import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const skillsFolder = import.meta.dirname;
const sharedGraders = path.join(skillsFolder, '../harness/graders');
const DENY_LIST = ['fresh', 'stale', 'salt', 'recorded'];
const FILE_PREFIX = 'file://';
const GRADER_EXTENSION: Record<string, string> = { code: '.ts', 'llm-judge': '.md', human: '.md' };

interface Assertion {
  readonly type?: string;
  readonly value?: unknown;
  readonly config?: unknown;
}

interface Proof {
  readonly passes: readonly string[];
  readonly fails: readonly string[];
}

interface TestCase {
  readonly description?: string;
  readonly vars?: { readonly fixture?: string };
  readonly assert?: readonly Assertion[];
  readonly metadata?: { readonly proof?: Proof };
}

type CodeGrader = (output: string, context: { config?: unknown }) => { pass: boolean };

const entries = (folder: string): string[] => (existsSync(folder) ? readdirSync(folder) : []);
const skills = entries(skillsFolder).filter((name) => statSync(path.join(skillsFolder, name)).isDirectory());
const skillFolder = (skill: string): string => path.join(skillsFolder, skill);
const stem = (name: string): string => name.replace(/\.[^.]+$/, '');
const isUnder = (file: string, folder: string): boolean => file.startsWith(`${folder}${path.sep}`);
const isTest = (file: string): boolean => file.endsWith('.test.ts');

const filesBelow = (folder: string): string[] =>
  entries(folder).flatMap((name) => {
    const full = path.join(folder, name);
    return statSync(full).isDirectory() ? filesBelow(full) : [full];
  });

const casesOf = (skill: string): TestCase[] =>
  entries(path.join(skillFolder(skill), 'cases'))
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => JSON.parse(readFileSync(path.join(skillFolder(skill), 'cases', name), 'utf8')) as TestCase[]);

const graderPath = (skill: string, assertion: Assertion): string | undefined =>
  typeof assertion.value === 'string' && assertion.value.startsWith(FILE_PREFIX)
    ? path.resolve(skillFolder(skill), assertion.value.slice(FILE_PREFIX.length))
    : undefined;

const fileGraders = (skill: string, testCase: TestCase) =>
  (testCase.assert ?? []).flatMap((assertion) => {
    const file = graderPath(skill, assertion);
    return file === undefined ? [] : [{ assertion, file }];
  });

const resolvesInside = (skill: string, file: string): boolean =>
  existsSync(file) && (isUnder(file, skillFolder(skill)) || isUnder(file, sharedGraders));

const unresolvedFixture = (skill: string, testCase: TestCase): string[] => {
  const fixture = testCase.vars?.fixture;
  const missing = fixture !== undefined && !existsSync(path.join(skillFolder(skill), 'fixtures', fixture));
  return missing ? [`${skill}: ${testCase.description} fixture ${fixture}`] : [];
};

const unresolvedGraders = (skill: string, testCase: TestCase): string[] =>
  fileGraders(skill, testCase)
    .filter(({ file }) => !resolvesInside(skill, file))
    .map(({ assertion }) => `${skill}: ${testCase.description} grader ${String(assertion.value)}`);

const namesOf = (skill: string) => {
  const folder = skillFolder(skill);
  const fixtures = entries(path.join(folder, 'fixtures')).map((name) => ({ kind: 'fixture', name }));
  const graders = filesBelow(path.join(folder, 'graders'))
    .filter((file) => !isTest(file))
    .map((file) => ({ kind: 'grader', name: stem(path.basename(file)) }));
  const outputs = entries(path.join(folder, 'labeled-outputs')).map((name) => ({
    kind: 'labeled output',
    name: stem(name),
  }));
  return [...fixtures, ...graders, ...outputs].map((entry) => ({ skill, ...entry }));
};

const misplacedGraders = (skill: string): string[] => {
  const graders = path.join(skillFolder(skill), 'graders');
  return filesBelow(graders)
    .filter((file) => !isTest(file))
    .filter((file) => {
      const [kind = ''] = path.relative(graders, file).split(path.sep);
      return GRADER_EXTENSION[kind] !== path.extname(file);
    })
    .map((file) => path.relative(skillsFolder, file));
};

const loadGrader = async (file: string): Promise<CodeGrader> =>
  ((await import(pathToFileURL(file).href)) as { default: CodeGrader }).default;

const labeledOutput = (skill: string, name: string): string =>
  readFileSync(path.join(skillFolder(skill), 'labeled-outputs', name), 'utf8');

const proofFailures = async (skill: string, testCase: TestCase): Promise<{ wrong: string[]; proven: number }> => {
  const wrong: string[] = [];
  let proven = 0;
  const { proof } = testCase.metadata ?? {};
  for (const { assertion, file } of fileGraders(skill, testCase).filter(
    ({ assertion }) => assertion.type === 'javascript',
  )) {
    if (proof === undefined) {
      wrong.push(`${skill}: ${testCase.description} has a code grader and no metadata.proof`);
      continue;
    }
    const grade = await loadGrader(file);
    const expectations = [
      ...proof.passes.map((name) => [name, true] as const),
      ...proof.fails.map((name) => [name, false] as const),
    ];
    for (const [name, expected] of expectations) {
      proven += 1;
      const { pass } = grade(labeledOutput(skill, name), { config: assertion.config });
      if (pass !== expected)
        wrong.push(`${testCase.description}: ${path.basename(file)} on ${name} should be ${expected}`);
    }
  }
  return { wrong, proven };
};

const skillsWithProofs = skills.filter((skill) =>
  casesOf(skill).some((testCase) => testCase.metadata?.proof !== undefined),
);

describe('every skill folder under evals/skills', () => {
  describe('success cases', () => {
    it('holds the refine skill, so the checks below have something to look at', () => {
      // ASSERT
      expect(skills).toContain('refine');
    });

    it('resolves each case fixture and each file:// grader inside the skill folder or the shared graders (AC-1)', () => {
      // ACT
      const unresolved = skills.flatMap((skill) =>
        casesOf(skill).flatMap((testCase) => [
          ...unresolvedFixture(skill, testCase),
          ...unresolvedGraders(skill, testCase),
        ]),
      );

      // ASSERT
      expect(unresolved).toEqual([]);
    });

    it('names every fixture <subject>-<state>, and no fixture, grader or labeled output is on the deny-list (AC-2)', () => {
      // ARRANGE
      const named = skills.flatMap(namesOf);

      // ACT
      const onDenyList = named.filter(({ name }) => DENY_LIST.includes(name));
      const oneWord = named.filter(({ kind, name }) => kind === 'fixture' && name.split('-').length < 2);

      // ASSERT
      expect(onDenyList).toEqual([]);
      expect(oneWord).toEqual([]);
    });

    it('keeps every grader under graders/code, graders/llm-judge or graders/human, in the format of its kind (AC-5)', () => {
      // ACT
      const misplaced = skills.flatMap(misplacedGraders);

      // ASSERT
      expect(misplaced).toEqual([]);
    });

    it('passes every passes output and fails every fails output with each code grader of a case (AC-10)', async () => {
      // ACT
      const outcomes = await Promise.all(
        skillsWithProofs.flatMap((skill) => casesOf(skill).map((testCase) => proofFailures(skill, testCase))),
      );

      // ASSERT
      expect(outcomes.flatMap(({ wrong }) => wrong)).toEqual([]);
      expect(outcomes.reduce((total, { proven }) => total + proven, 0)).toBeGreaterThan(0);
    });
  });

  describe('failure cases', () => {
    it('flags a code grader that contradicts the label of a labeled output', async () => {
      // ARRANGE
      const mislabeled: TestCase = {
        description: 'mislabeled',
        assert: [{ type: 'javascript', value: 'file://graders/code/asks-workflow.ts' }],
        metadata: { proof: { passes: ['stops-at-migration.md'], fails: ['skips-profile.md'] } },
      };
      const contradicted = ['asks-workflow.ts on stops-at-migration.md', 'asks-workflow.ts on skips-profile.md'];

      // ACT
      const { wrong } = await proofFailures('refine', mislabeled);

      // ASSERT
      expect(wrong).toHaveLength(contradicted.length);
      contradicted.forEach((label, index) => expect(wrong[index]).toContain(label));
    });

    it('flags a case with a code grader and no proof', async () => {
      // ARRANGE
      const unproven: TestCase = {
        description: 'unproven',
        assert: [{ type: 'javascript', value: 'file://graders/code/asks-workflow.ts' }],
      };

      // ACT
      const { wrong } = await proofFailures('refine', unproven);

      // ASSERT
      expect(wrong).toEqual([expect.stringContaining('no metadata.proof')]);
    });
  });

  describe('edge cases', () => {
    it('reads a skill without cases, fixtures or graders as empty, not as an error', () => {
      // ARRANGE
      const missing = 'no-such-skill';

      // ACT
      const found = [casesOf(missing), namesOf(missing), misplacedGraders(missing)];

      // ASSERT
      expect(found).toEqual([[], [], []]);
    });
  });
});
