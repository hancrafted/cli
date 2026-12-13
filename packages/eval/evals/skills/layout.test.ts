import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  caseFailures,
  GRADER_ENTRY,
  GRADER_TEST,
  graderFolders,
  graderName,
  isLoose,
  shapeFailures,
  UNMOVED,
  unreadExamples,
} from '../harness/grader-shape.pure.ts';
import type { GraderContext } from '../harness/metadata.pure.ts';
import {
  type CaseProof,
  parseRound,
  PROOF_FILE,
  PROOF_FOLDER,
  type ProofFile,
  proofShapeFailures,
  type Round,
} from '../harness/proof.pure.ts';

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
    readonly id?: string;
    readonly suite?: string;
    readonly why?: string;
  };
}

interface Suite {
  readonly suite: string;
  readonly cases: readonly TestCase[];
}

type CodeGrader = (output: string, context: GraderContext) => { pass: boolean };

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
  const graders = [
    ...new Set(
      graderFiles(path.join(folder, 'graders'))
        .filter((file) => !isTest(file))
        .map((file) => graderName(`graders/${file}`)),
    ),
  ].map((name) => ({ kind: 'grader', name }));
  return [...fixtures, ...graders].map((entry) => ({ skill, ...entry }));
};

const posix = (file: string): string => file.split(path.sep).join('/');

const graderFiles = (root: string): string[] => filesBelow(root).map((file) => posix(path.relative(root, file)));

const misplacedGraders = (skill: string): string[] => {
  const graders = path.join(skillFolder(skill), 'graders');
  return graderFiles(graders)
    .filter((file) => !isTest(file) && file.includes('/'))
    .filter((file) => {
      const [kind = ''] = file.split('/');
      const extension = GRADER_EXTENSION[kind];
      return extension === undefined || (isLoose(file) && extension !== path.extname(file));
    })
    .map((file) => `${skill}/graders/${file}`);
};

const kindFiles = (root: string): string[] =>
  Object.keys(GRADER_ENTRY).flatMap((kind) => graderFiles(path.join(root, kind)).map((file) => `${kind}/${file}`));

const unmovedOf = (root: string): string[] => {
  const file = path.join(root, UNMOVED);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as string[]) : [];
};

const graderRoots = (): string[] => [...skills.map((skill) => path.join(skillFolder(skill), 'graders')), sharedGraders];

const rootLabel = (root: string): string => posix(path.relative(path.dirname(skillsFolder), root));

const treeShapeFailures = (root: string): string[] =>
  shapeFailures(kindFiles(root), unmovedOf(root)).map((failure) => `${rootLabel(root)}/${failure}`);

const treeCaseFailures = (root: string): string[] => {
  const unmoved = unmovedOf(root);
  return graderFolders(kindFiles(root).filter((file) => !unmoved.includes(file)))
    .filter(({ kind, files }) => kind === 'code' && files.includes(GRADER_TEST.code ?? ''))
    .flatMap(({ name, files }) => {
      const source = readFileSync(path.join(root, 'code', name, GRADER_TEST.code ?? ''), 'utf8');
      return [...caseFailures(name, source), ...unreadExamples(name, files, source)];
    })
    .map((failure) => `${rootLabel(root)}/code/${failure}`);
};

const loadGrader = async (file: string): Promise<CodeGrader> =>
  ((await import(pathToFileURL(file).href)) as { default: CodeGrader }).default;

const codeGraders = (skill: string, testCase: TestCase) =>
  fileGraders(skill, testCase).filter(({ assertion }) => assertion.type === 'javascript');

interface ProofStore {
  readonly proof: ProofFile;
  readonly files: readonly string[];
  readonly read: (name: string) => Round;
}

const proofFolder = (skill: string, suite: string): string =>
  path.join(skillFolder(skill), 'cases', suite, PROOF_FOLDER);

const proofStore = (skill: string, suite: string): ProofStore => {
  const folder = proofFolder(skill, suite);
  const file = path.join(folder, PROOF_FILE);
  return {
    proof: existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as ProofFile) : {},
    files: entries(folder).filter((name) => name !== PROOF_FILE),
    read: (name) => parseRound(name, readFileSync(path.join(folder, name), 'utf8')),
  };
};

const verdictsOn = (skill: string, testCase: TestCase, round: Round) =>
  Promise.all(
    codeGraders(skill, testCase).map(async ({ assertion, file }) => ({
      label: path.relative(skillFolder(skill), file),
      pass: (await loadGrader(file))(round.output, {
        config: assertion.config as GraderContext['config'],
        metadata: round.metadata,
      }).pass,
    })),
  );

const caseProofFailures = async (
  skill: string,
  testCase: TestCase,
  { entry, store }: { entry: CaseProof; store: ProofStore },
) => {
  const [good, bad] = await Promise.all([
    verdictsOn(skill, testCase, store.read(entry.good)),
    verdictsOn(skill, testCase, store.read(entry.bad)),
  ]);
  return [
    ...good.filter(({ pass }) => !pass).map(({ label }) => `${label} fails the known-good round ${entry.good}`),
    ...(bad.some(({ pass }) => !pass) ? [] : [`no code grader fails the known-bad round ${entry.bad}`]),
  ].map((failure) => `${testCase.metadata?.id}: ${failure}`);
};

/** Every code grader of a case passes its known-good round, one fails its known-bad round, and a code grader never goes without an entry. */
const suiteProofFailures = async (skill: string, { cases }: Suite, store: ProofStore): Promise<string[]> => {
  const ids = cases.flatMap(({ metadata }) => metadata?.id ?? []);
  const provable = cases.filter((testCase) => codeGraders(skill, testCase).length > 0);
  const proven = provable.flatMap((testCase) => {
    const entry = store.proof[testCase.metadata?.id ?? ''];
    const present = entry !== undefined && store.files.includes(entry.good) && store.files.includes(entry.bad);
    return present ? [caseProofFailures(skill, testCase, { entry, store })] : [];
  });
  const provableIds = provable.flatMap(({ metadata }) => metadata?.id ?? []);
  return [
    ...proofShapeFailures(store.proof, { caseIds: ids, provable: provableIds, files: store.files }),
    ...(await Promise.all(proven)).flat(),
  ];
};

const named = (id: string, overrides: Partial<TestCase> = {}): TestCase => ({
  description: `${id} · a case`,
  metadata: { id, suite: 'calibration', why: 'It proves one thing.' },
  ...overrides,
});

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

    it('names every fixture <subject>-<state>, and no fixture or grader is on the deny-list (AC-2)', () => {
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

    it('holds every grader in evals/ in a graders/<kind>/<name>/ folder, except the exact paths each unmoved.json lists (AC-1)', () => {
      // ACT
      const failures = graderRoots().flatMap(treeShapeFailures);

      // ASSERT
      expect(failures).toEqual([]);
    });

    it('opens every case of a code grader with "passes when" or "fails when", under a describe named for it, and reads every example (AC-4, AC-5)', () => {
      // ACT
      const failures = graderRoots().flatMap(treeCaseFailures);

      // ASSERT
      expect(failures).toEqual([]);
    });

    it('runs every code grader of a case on its known-good round (all pass) and its known-bad round (one fails), and gives each case with a code grader a proof entry (AC-8)', async () => {
      // ACT
      const failures = await Promise.all(
        skills.flatMap((skill) =>
          suitesOf(skill).map(async (suite) =>
            (await suiteProofFailures(skill, suite, proofStore(skill, suite.suite))).map(
              (failure) => `${skill}/${suite.suite}: ${failure}`,
            ),
          ),
        ),
      );

      // ASSERT
      expect(failures.flat()).toEqual([]);
      expect(Object.keys(proofStore('refine', 'calibration').proof)).toContain('CAL01');
    });

    it('holds no metadata.proof and no reference to a labeled output in any case file (AC-9)', () => {
      // ACT
      const found = skills.flatMap((skill) =>
        entries(path.join(skillFolder(skill), 'cases'))
          .filter((name) => name.endsWith('.json'))
          .filter((name) =>
            /"proof"|labeled-outputs/.test(readFileSync(path.join(skillFolder(skill), 'cases', name), 'utf8')),
          )
          .map((name) => `${skill}/cases/${name}`),
      );

      // ASSERT
      expect(found).toEqual([]);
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

    const askingCase = (id: string): TestCase =>
      named(id, {
        assert: [{ type: 'javascript', value: 'file://graders/code/asks-workflow/grade.ts' }],
      });
    const workflowRound =
      '❓ **C1 · What kind of work is this Source?**\n\n1. Feature: a new behaviour for users.\n2. Change Request: a behaviour that works today changes.\n3. Bug: something that worked is wrong.\n';
    const storeOf = (rounds: Record<string, string>, proof: ProofFile): ProofStore => ({
      proof,
      files: Object.keys(rounds),
      read: (name) => parseRound(name, rounds[name] ?? ''),
    });
    const suiteOf = (...cases: TestCase[]): Suite => ({ suite: 'calibration', cases });

    it('flags a known-good round that a code grader of the case fails', async () => {
      // ARRANGE
      const store = storeOf(
        { 'CAL01.good.md': 'Nothing asked.\n', 'CAL01.bad.md': 'Nothing asked.\n' },
        { CAL01: { good: 'CAL01.good.md', bad: 'CAL01.bad.md' } },
      );

      // ACT
      const failures = await suiteProofFailures('refine', suiteOf(askingCase('CAL01')), store);

      // ASSERT
      expect(failures).toEqual([
        expect.stringContaining('CAL01: graders/code/asks-workflow/grade.ts fails the known-good round CAL01.good.md'),
      ]);
    });

    it('flags a known-bad round that every code grader of the case passes', async () => {
      // ARRANGE
      const store = storeOf(
        { 'CAL01.good.md': workflowRound, 'CAL01.bad.md': workflowRound },
        { CAL01: { good: 'CAL01.good.md', bad: 'CAL01.bad.md' } },
      );

      // ACT
      const failures = await suiteProofFailures('refine', suiteOf(askingCase('CAL01')), store);

      // ASSERT
      expect(failures).toEqual(['CAL01: no code grader fails the known-bad round CAL01.bad.md']);
    });

    it('accepts a known-bad round that only one of two code graders fails', async () => {
      // ARRANGE: the round asks the workflow, so asks-workflow passes it, and ends with no salt, so last-line-contains fails it
      const salted: TestCase = named('CAL01', {
        assert: [
          { type: 'javascript', value: 'file://graders/code/asks-workflow/grade.ts' },
          {
            type: 'javascript',
            value: 'file://../../harness/graders/code/last-line-contains/grade.ts',
            config: { text: '🧂' },
          },
        ],
      });
      const store = storeOf(
        { 'CAL01.good.md': `${workflowRound}\n🧂\n`, 'CAL01.bad.md': workflowRound },
        { CAL01: { good: 'CAL01.good.md', bad: 'CAL01.bad.md' } },
      );

      // ACT
      const failures = await suiteProofFailures('refine', suiteOf(salted), store);

      // ASSERT
      expect(failures).toEqual([]);
    });

    it('hands a json round its run metadata, so a metadata grader is proven too', async () => {
      // ARRANGE
      const dispatching: TestCase = named('WF02', {
        assert: [
          {
            type: 'javascript',
            value: 'file://graders/code/workflow-dispatch-names-model/grade.ts',
            config: { expected: 'haiku' },
          },
        ],
      });
      const round = (model: string): string =>
        JSON.stringify({
          output: 'done',
          metadata: { toolCallsObserved: true, toolCalls: [{ name: 'Agent', input: { model } }] },
        });
      const store = storeOf(
        { 'WF02.good.json': round('haiku'), 'WF02.bad.json': round('opus') },
        { WF02: { good: 'WF02.good.json', bad: 'WF02.bad.json' } },
      );

      // ACT
      const failures = await suiteProofFailures('refine', suiteOf(dispatching), store);

      // ASSERT
      expect(failures).toEqual([]);
    });

    it('flags a case with a code grader and no proof entry', async () => {
      // ACT
      const failures = await suiteProofFailures('refine', suiteOf(askingCase('CAL01')), storeOf({}, {}));

      // ASSERT
      expect(failures).toEqual(['CAL01 has a code grader and no proof entry']);
    });

    it('flags a vars.rubric that names no file', () => {
      // ARRANGE
      const lost: TestCase = { description: 'lost', vars: { rubric: 'file://graders/llm-judge/nothing.md' } };

      // ACT
      const unresolved = unresolvedRubric('refine', lost);

      // ASSERT
      expect(unresolved).toEqual([expect.stringContaining('nothing.md')]);
    });
  });

  describe('edge cases', () => {
    it('reads a skill without cases, fixtures or graders as empty, not as an error', () => {
      // ARRANGE
      const missing = 'no-such-skill';

      // ACT
      const found = [casesOf(missing), namesOf(missing), misplacedGraders(missing), unmovedOf(missing)];

      // ASSERT
      expect(found).toEqual([[], [], [], []]);
    });
  });
});
