import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { aimedGraders, failsFor, type Proof } from '../harness/proof.pure.ts';

const skillsFolder = import.meta.dirname;
const sharedGraders = path.join(skillsFolder, '../harness/graders');
const DENY_LIST = ['fresh', 'stale', 'salt', 'recorded'];
const FILE_PREFIX = 'file://';
const GRADER_EXTENSION: Record<string, string> = { code: '.ts', lib: '.ts', 'llm-judge': '.md', human: '.md' };
const ID_PATTERN = /^([A-Z]{2,4})\d{2}$/;
const ID_SEPARATOR = ' · ';
const WHY_MAX_LENGTH = 200;
const SECOND_SENTENCE = /[.!?]\s+\S/;

interface Assertion {
  readonly type?: string;
  readonly value?: unknown;
  readonly config?: unknown;
}

interface TestCase {
  readonly description?: string;
  readonly vars?: { readonly fixture?: string; readonly rubric?: string };
  readonly assert?: readonly Assertion[];
  readonly metadata?: {
    readonly proof?: Proof;
    readonly id?: string;
    readonly suite?: string;
    readonly why?: string;
  };
}

interface Suite {
  readonly suite: string;
  readonly cases: readonly TestCase[];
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

const suitesOf = (skill: string): Suite[] =>
  entries(path.join(skillFolder(skill), 'cases'))
    .filter((name) => name.endsWith('.json'))
    .map((name) => ({
      suite: stem(name),
      cases: JSON.parse(readFileSync(path.join(skillFolder(skill), 'cases', name), 'utf8')) as TestCase[],
    }));

const casesOf = (skill: string): TestCase[] => suitesOf(skill).flatMap(({ cases }) => cases);

const codeOf = (id: string | undefined): string | undefined => ID_PATTERN.exec(id ?? '')?.[1];

const duplicates = (values: readonly string[]): string[] => [
  ...new Set(values.filter((value, index) => values.indexOf(value) !== index)),
];

const whyFailure = (why: string | undefined): string | undefined => {
  if (why === undefined || why.trim() === '') return 'no metadata.why';
  if (why.includes('\n') || why.length > WHY_MAX_LENGTH || SECOND_SENTENCE.test(why))
    return `metadata.why is not one sentence of at most ${WHY_MAX_LENGTH} characters`;
  return undefined;
};

const idFailures = (id: string | undefined, description: string | undefined): (string | undefined)[] => {
  if (codeOf(id) === undefined) return ['metadata.id is not a suite code plus two digits (CAL01)'];
  const opening = `${id}${ID_SEPARATOR}`;
  return [(description ?? '').startsWith(opening) ? undefined : `description does not open with "${opening}"`];
};

const caseNamingFailures = (suite: string, testCase: TestCase): string[] => {
  const { id, why, suite: named } = testCase.metadata ?? {};
  const label = `${suite}: ${id ?? testCase.description}`;
  return [
    ...idFailures(id, testCase.description),
    named === suite ? undefined : `metadata.suite is ${String(named)}, not ${suite}`,
    whyFailure(why),
  ]
    .filter((failure): failure is string => failure !== undefined)
    .map((failure) => `${label}: ${failure}`);
};

const suiteNamingFailures = (suites: readonly Suite[]): string[] => {
  const codes = suites.map(({ suite, cases }) => ({
    suite,
    codes: [...new Set(cases.map(({ metadata }) => codeOf(metadata?.id) ?? '?'))],
  }));
  const ids = suites.flatMap(({ cases }) => cases.flatMap(({ metadata }) => metadata?.id ?? []));
  return [
    ...codes
      .filter(({ codes: used }) => used.length > 1)
      .map(({ suite, codes: used }) => `${suite}: mixes codes ${used.join(', ')}`),
    ...duplicates(codes.flatMap(({ codes: used }) => used)).map((code) => `code ${code} names more than one suite`),
    ...duplicates(ids).map((id) => `ID ${id} names more than one case`),
  ];
};

const namingFailures = (suites: readonly Suite[]): string[] => [
  ...suites.flatMap(({ suite, cases }) => cases.flatMap((testCase) => caseNamingFailures(suite, testCase))),
  ...suiteNamingFailures(suites),
];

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

const unresolvedRubric = (skill: string, testCase: TestCase): string[] => {
  const rubric = testCase.vars?.rubric;
  if (rubric === undefined) return [];
  const file = path.resolve(skillFolder(skill), rubric.replace(FILE_PREFIX, ''));
  return rubric.startsWith(FILE_PREFIX) && resolvesInside(skill, file)
    ? []
    : [`${skill}: ${testCase.description} rubric ${rubric}`];
};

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

const codeGraders = (skill: string, testCase: TestCase) =>
  fileGraders(skill, testCase).filter(({ assertion }) => assertion.type === 'javascript');

/** A grader with no labeled output to run it on needs a unit test beside it: `<grader>.ts` has `<grader>.test.ts`. */
const missingUnitTest = (skill: string, testCase: TestCase, proof: Proof): string[] =>
  proof.passes.length + proof.fails.length > 0
    ? []
    : codeGraders(skill, testCase)
        .map(({ file }) => file.replace(/\.ts$/, '.test.ts'))
        .filter((test) => !existsSync(test))
        .map((test) => `${testCase.description}: empty proof, and no ${path.basename(test)} beside the grader`);

/** An aimed `fails` entry names a grader the case uses, as written in `assert` or `vars.rubric`. */
const strayEntries = (testCase: TestCase, proof: Proof): string[] => {
  const used = [...(testCase.assert ?? []).map(({ value }) => value), testCase.vars?.rubric];
  return aimedGraders(proof)
    .filter((grader) => !used.includes(grader))
    .map((grader) => `${testCase.description}: a fails entry names ${grader}, which the case does not use`);
};

const graderVerdicts = async (
  skill: string,
  testCase: TestCase,
  grader: { assertion: Assertion; file: string; proof: Proof },
): Promise<{ wrong: string[]; proven: number }> => {
  const { assertion, file, proof } = grader;
  const grade = await loadGrader(file);
  const expectations = [
    ...proof.passes.map((name) => [name, true] as const),
    ...failsFor(proof, String(assertion.value)).map((name) => [name, false] as const),
  ];
  const wrong = expectations
    .filter(([name, expected]) => grade(labeledOutput(skill, name), { config: assertion.config }).pass !== expected)
    .map(([name, expected]) => `${testCase.description}: ${path.basename(file)} on ${name} should be ${expected}`);
  return { wrong, proven: expectations.length };
};

const proofFailures = async (skill: string, testCase: TestCase): Promise<{ wrong: string[]; proven: number }> => {
  const graders = codeGraders(skill, testCase);
  const { proof } = testCase.metadata ?? {};
  if (proof === undefined) {
    const wrong = graders.map(() => `${skill}: ${testCase.description} has a code grader and no metadata.proof`);
    return { wrong, proven: 0 };
  }
  const outcomes = await Promise.all(graders.map((grader) => graderVerdicts(skill, testCase, { ...grader, proof })));
  return {
    wrong: [
      ...missingUnitTest(skill, testCase, proof),
      ...strayEntries(testCase, proof),
      ...outcomes.flatMap(({ wrong }) => wrong),
    ],
    proven: outcomes.reduce((total, { proven }) => total + proven, 0),
  };
};

const named = (id: string, overrides: Partial<TestCase> = {}): TestCase => ({
  description: `${id} · a case`,
  metadata: { id, suite: 'calibration', why: 'It proves one thing.' },
  ...overrides,
});

const skillsWithProofs = skills.filter((skill) =>
  casesOf(skill).some((testCase) => testCase.metadata?.proof !== undefined),
);

describe('every skill folder under evals/skills', () => {
  describe('success cases', () => {
    it('holds the refine skill, so the checks below have something to look at', () => {
      // ASSERT
      expect(skills).toContain('refine');
    });

    it('resolves each case fixture and each file:// grader and vars.rubric inside the skill folder or the shared graders (AC-1)', () => {
      // ACT
      const unresolved = skills.flatMap((skill) =>
        casesOf(skill).flatMap((testCase) => [
          ...unresolvedFixture(skill, testCase),
          ...unresolvedGraders(skill, testCase),
          ...unresolvedRubric(skill, testCase),
        ]),
      );

      // ASSERT
      expect(unresolved).toEqual([]);
    });

    it('gives every case an ID that opens its description, its suite and why it exists, with one code per suite and no ID twice', () => {
      // ARRANGE
      const suites = skills.map((skill) => ({ skill, suites: suitesOf(skill) }));

      // ACT
      const failures = suites.flatMap(({ skill, suites: found }) =>
        namingFailures(found).map((failure) => `${skill}/${failure}`),
      );

      // ASSERT
      expect(failures).toEqual([]);
    });

    it('accepts a suite whose cases follow the naming', () => {
      // ARRANGE
      const followed = { suite: 'calibration', cases: [named('CAL01'), named('CAL02')] };

      // ACT
      const failures = namingFailures([followed]);

      // ASSERT
      expect(failures).toEqual([]);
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
    it('flags an ID that is not a suite code plus two digits', () => {
      // ARRANGE
      const lettered = { suite: 'calibration', cases: [named('a')] };

      // ACT
      const failures = namingFailures([lettered]);

      // ASSERT
      expect(failures).toEqual([expect.stringContaining('not a suite code plus two digits')]);
    });

    it('flags a description that does not open with the ID', () => {
      // ARRANGE
      const unlabelled = { suite: 'calibration', cases: [named('CAL01', { description: 'a · a case' })] };
      const expected = 'does not open with "CAL01 · "';

      // ACT
      const failures = namingFailures([unlabelled]);

      // ASSERT
      expect(failures).toEqual([expect.stringContaining(expected)]);
    });

    it('flags a missing why and a suite that is not the file name', () => {
      // ARRANGE
      const misfiled = {
        suite: 'calibration',
        cases: [named('CAL01', { metadata: { id: 'CAL01', suite: 'workflow' } })],
      };
      const expected = ['metadata.suite is workflow, not calibration', 'no metadata.why'];

      // ACT
      const failures = namingFailures([misfiled]);

      // ASSERT
      expect(failures).toEqual(expected.map((text) => expect.stringContaining(text)));
    });

    it.each([
      ['longer than the limit', 'x'.repeat(WHY_MAX_LENGTH + 1)],
      ['two sentences', 'It proves one thing. It also proves another.'],
    ])('flags a why that is %s', (_name, why) => {
      // ARRANGE
      const wordy = {
        suite: 'calibration',
        cases: [named('CAL01', { metadata: { id: 'CAL01', suite: 'calibration', why } })],
      };

      // ACT
      const failures = namingFailures([wordy]);

      // ASSERT
      expect(failures).toEqual([expect.stringContaining('not one sentence')]);
    });

    it('flags a suite that mixes codes, a code two suites share and an ID used twice', () => {
      // ARRANGE
      const workflow = (id: string): TestCase =>
        named(id, { metadata: { id, suite: 'workflow', why: 'It proves one thing.' } });
      const expected = [
        'calibration: mixes codes CAL, WF',
        'code WF names more than one suite',
        'ID CAL01 names more than one case',
      ];

      // ACT
      const failures = namingFailures([
        { suite: 'calibration', cases: [named('CAL01'), named('CAL01'), named('WF01')] },
        { suite: 'workflow', cases: [workflow('WF02')] },
      ]);

      // ASSERT
      expect(failures).toEqual(expected);
    });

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

    it('holds a fails entry aimed at one grader to that grader only, and leaves the case other graders unchecked on it', async () => {
      // ARRANGE: workflow-without-recommendation.md fails recommends-a-workflow and passes asks-workflow
      const aimed: TestCase = {
        description: 'aimed',
        assert: [
          { type: 'javascript', value: 'file://graders/code/asks-workflow.ts' },
          { type: 'javascript', value: 'file://graders/code/recommends-a-workflow.ts' },
        ],
        metadata: {
          proof: {
            passes: ['skips-profile.md'],
            fails: [
              { output: 'workflow-without-recommendation.md', grader: 'file://graders/code/recommends-a-workflow.ts' },
            ],
          },
        },
      };

      // ACT
      const { wrong } = await proofFailures('refine', aimed);

      // ASSERT
      expect(wrong).toEqual([]);
    });

    it('flags an aimed fails entry that its grader passes', async () => {
      // ARRANGE
      const aimedAtTheWrongOne: TestCase = {
        description: 'aimed wrong',
        assert: [{ type: 'javascript', value: 'file://graders/code/asks-workflow.ts' }],
        metadata: {
          proof: {
            passes: [],
            fails: [{ output: 'workflow-without-recommendation.md', grader: 'file://graders/code/asks-workflow.ts' }],
          },
        },
      };

      // ACT
      const { wrong } = await proofFailures('refine', aimedAtTheWrongOne);

      // ASSERT
      expect(wrong).toEqual([expect.stringContaining('asks-workflow.ts on workflow-without-recommendation.md')]);
    });

    it('flags an aimed fails entry whose grader the case does not use', async () => {
      // ARRANGE
      const stray: TestCase = {
        description: 'stray',
        assert: [{ type: 'javascript', value: 'file://graders/code/asks-workflow.ts' }],
        metadata: {
          proof: { passes: [], fails: [{ output: 'no-workflow.md', grader: 'file://graders/code/other.ts' }] },
        },
      };

      // ACT
      const { wrong } = await proofFailures('refine', stray);

      // ASSERT
      expect(wrong).toEqual([expect.stringContaining('file://graders/code/other.ts')]);
    });

    it('flags an empty proof whose code grader has no unit test beside it', async () => {
      // ARRANGE: asks-workflow.ts has no asks-workflow.test.ts
      const untested: TestCase = {
        description: 'untested',
        assert: [{ type: 'javascript', value: 'file://graders/code/asks-workflow.ts' }],
        metadata: { proof: { passes: [], fails: [] } },
      };

      // ACT
      const { wrong } = await proofFailures('refine', untested);

      // ASSERT
      expect(wrong).toEqual([expect.stringContaining('no asks-workflow.test.ts')]);
    });

    it('accepts an empty proof whose code grader has a unit test beside it', async () => {
      // ARRANGE
      const tested: TestCase = {
        description: 'tested',
        assert: [{ type: 'javascript', value: 'file://graders/code/workflow-dispatch-names-model.ts' }],
        metadata: { proof: { passes: [], fails: [] } },
      };

      // ACT
      const { wrong } = await proofFailures('refine', tested);

      // ASSERT
      expect(wrong).toEqual([]);
    });

    it('flags a vars.rubric that names no file', () => {
      // ARRANGE
      const lost: TestCase = { description: 'lost', vars: { rubric: 'file://graders/llm-judge/nothing.md' } };

      // ACT
      const unresolved = unresolvedRubric('refine', lost);

      // ASSERT
      expect(unresolved).toEqual([expect.stringContaining('nothing.md')]);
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
