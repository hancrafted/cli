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
const GRADER_ENTRY: Record<string, string> = { code: 'grade.ts', 'llm-judge': 'rubric.md', human: 'instructions.md' };
const GRADER_TEST = 'grade.test.ts';
const EXAMPLES = 'examples';
const UNMOVED = 'unmoved.json';
const NEGATION_WORDS = ['not', 'no'];
const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CASE_OPENINGS = ['passes when ', 'fails when '];
const CASE_TITLE = /^\s*(?:it|test)(?:\.\w+)*\(\s*(['"`])(.*?)\1/gm;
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
  const graders = [
    ...new Set(
      graderFiles(path.join(folder, 'graders'))
        .filter((file) => !isTest(file))
        .map(graderName),
    ),
  ].map((name) => ({ kind: 'grader', name }));
  const outputs = entries(path.join(folder, 'labeled-outputs')).map((name) => ({
    kind: 'labeled output',
    name: stem(name),
  }));
  return [...fixtures, ...graders, ...outputs].map((entry) => ({ skill, ...entry }));
};

const posix = (file: string): string => file.split(path.sep).join('/');
const isDefined = <T>(value: T | undefined): value is T => value !== undefined;
const isLoose = (file: string): boolean => file.split('/').length === 2;
const isExample = (file: string): boolean => file.startsWith(`${EXAMPLES}/`);
const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const graderFiles = (root: string): string[] => filesBelow(root).map((file) => posix(path.relative(root, file)));

const graderName = (file: string): string => {
  const [kind = '', name = ''] = file.split('/');
  return kind === 'lib' || isLoose(file) ? stem(name) : name;
};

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

interface GraderFolder {
  readonly kind: string;
  readonly name: string;
  readonly files: readonly string[];
}

const kindFiles = (root: string): string[] =>
  Object.keys(GRADER_ENTRY).flatMap((kind) => graderFiles(path.join(root, kind)).map((file) => `${kind}/${file}`));

const unmovedOf = (root: string): string[] => {
  const file = path.join(root, UNMOVED);
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as string[]) : [];
};

const graderFolders = (files: readonly string[]): GraderFolder[] => {
  const folders = new Map<string, { kind: string; name: string; files: string[] }>();
  for (const file of files.filter((found) => !isLoose(found))) {
    const [kind = '', name = '', ...rest] = file.split('/');
    const folder = folders.get(`${kind}/${name}`) ?? { kind, name, files: [] };
    folder.files.push(rest.join('/'));
    folders.set(`${kind}/${name}`, folder);
  }
  return [...folders.values()];
};

const nameFailures = (name: string): string[] =>
  [
    KEBAB_CASE.test(name) ? undefined : 'the name is not kebab-case',
    name.split('-').some((word) => NEGATION_WORDS.includes(word))
      ? 'the name holds a not- or no- word: name what a passing output does'
      : undefined,
  ].filter(isDefined);

const folderFailures = ({ kind, name, files }: GraderFolder): string[] => {
  const needed = kind === 'code' ? [GRADER_ENTRY[kind] ?? '', GRADER_TEST] : [GRADER_ENTRY[kind] ?? ''];
  const allowed = (file: string): boolean => needed.includes(file) || isExample(file);
  return [
    ...needed.filter((file) => !files.includes(file)).map((file) => `no ${file}`),
    files.some(isExample) ? undefined : `no ${EXAMPLES}/`,
    ...files.filter((file) => !allowed(file)).map((file) => `${file} is not its entry, ${GRADER_TEST} or an example`),
    ...nameFailures(name),
  ]
    .filter(isDefined)
    .map((failure) => `${kind}/${name}: ${failure}`);
};

const shapeFailures = (files: readonly string[], unmoved: readonly string[]): string[] => {
  const moved = files.filter((file) => !unmoved.includes(file));
  return [
    ...unmoved.filter((file) => !files.includes(file)).map((file) => `${UNMOVED} lists ${file}, which is gone`),
    ...moved.filter(isLoose).map((file) => `${file} sits outside a grader folder`),
    ...graderFolders(moved).flatMap(folderFailures),
  ];
};

const caseFailures = (name: string, source: string): string[] => {
  const titles = [...source.matchAll(CASE_TITLE)].map((match) => match[2] ?? '');
  const named = new RegExp(`\\bdescribe\\(\\s*(['"\`])${escapeRegExp(name)}\\1`).test(source);
  return [
    named ? undefined : `no describe named ${name}`,
    ...titles
      .filter((title) => !CASE_OPENINGS.some((opening) => title.startsWith(opening)))
      .map((title) => `case "${title}" opens with neither "passes when" nor "fails when"`),
    ...CASE_OPENINGS.filter((opening) => !titles.some((title) => title.startsWith(opening))).map(
      (opening) => `no case opens with "${opening.trim()}"`,
    ),
  ]
    .filter(isDefined)
    .map((failure) => `${name}: ${failure}`);
};

const unreadExamples = (name: string, files: readonly string[], source: string): string[] =>
  files
    .filter(isExample)
    .map((file) => path.posix.basename(file))
    .filter((example) => !source.includes(example))
    .map((example) => `${name}: no test reads ${EXAMPLES}/${example}`);

const graderRoots = (): string[] => [...skills.map((skill) => path.join(skillFolder(skill), 'graders')), sharedGraders];

const rootLabel = (root: string): string => posix(path.relative(path.dirname(skillsFolder), root));

const treeShapeFailures = (root: string): string[] =>
  shapeFailures(kindFiles(root), unmovedOf(root)).map((failure) => `${rootLabel(root)}/${failure}`);

const treeCaseFailures = (root: string): string[] => {
  const unmoved = unmovedOf(root);
  return graderFolders(kindFiles(root).filter((file) => !unmoved.includes(file)))
    .filter(({ kind, files }) => kind === 'code' && files.includes(GRADER_TEST))
    .flatMap(({ name, files }) => {
      const source = readFileSync(path.join(root, 'code', name, GRADER_TEST), 'utf8');
      return [...caseFailures(name, source), ...unreadExamples(name, files, source)];
    })
    .map((failure) => `${rootLabel(root)}/code/${failure}`);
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

    it('accepts a code grader folder with its entry, its test and an example', () => {
      // ARRANGE
      const files = [
        'code/asks-workflow/grade.ts',
        'code/asks-workflow/grade.test.ts',
        'code/asks-workflow/examples/a.md',
      ];

      // ACT
      const failures = shapeFailures(files, []);

      // ASSERT
      expect(failures).toEqual([]);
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

    it('flags a grader file outside a grader folder unless unmoved.json lists it, and a listed file that is gone', () => {
      // ARRANGE
      const files = ['code/asks-workflow.ts', 'code/lists-saved-answers.ts'];
      const unmoved = ['code/lists-saved-answers.ts', 'code/replies-in-german.ts'];
      const expected = [
        'unmoved.json lists code/replies-in-german.ts, which is gone',
        'code/asks-workflow.ts sits outside a grader folder',
      ];

      // ACT
      const failures = shapeFailures(files, unmoved);

      // ASSERT
      expect(failures).toEqual(expected);
    });

    it('flags a code grader folder without its entry, its test or an example, and a file that is none of them', () => {
      // ARRANGE
      const files = ['code/asks-workflow/helper.ts'];
      const expected = [
        'code/asks-workflow: no grade.ts',
        'code/asks-workflow: no grade.test.ts',
        'code/asks-workflow: no examples/',
        'code/asks-workflow: helper.ts is not its entry, grade.test.ts or an example',
      ];

      // ACT
      const failures = shapeFailures(files, []);

      // ASSERT
      expect(failures).toEqual(expected);
    });

    it('asks an LLM-judge grader for rubric.md and a human grader for instructions.md', () => {
      // ARRANGE
      const files = ['llm-judge/asks-update/examples/a.md', 'human/reads-clearly/examples/a.md'];
      const expected = ['llm-judge/asks-update: no rubric.md', 'human/reads-clearly: no instructions.md'];

      // ACT
      const failures = shapeFailures(files, []);

      // ASSERT
      expect(failures).toEqual(expected);
    });

    it.each([
      ['does-not-carry-domain-note-over', 'not'],
      ['asks-no-profile-questions', 'no'],
    ])('flags the grader name %s, which holds the word %s', (name) => {
      // ARRANGE
      const files = [`human/${name}/instructions.md`, `human/${name}/examples/a.md`];

      // ACT
      const failures = shapeFailures(files, []);

      // ASSERT
      expect(failures).toEqual([expect.stringContaining('not- or no- word')]);
    });

    it('flags a grader test without a describe named for the grader, or with a case that opens otherwise', () => {
      // ARRANGE
      const source =
        "describe('success cases', () => {\n  it('passes when it asks', () => {});\n  it('reads the heading', () => {});\n});";
      const expected = [
        'asks-workflow: no describe named asks-workflow',
        'asks-workflow: case "reads the heading" opens with neither "passes when" nor "fails when"',
        'asks-workflow: no case opens with "fails when"',
      ];

      // ACT
      const failures = caseFailures('asks-workflow', source);

      // ASSERT
      expect(failures).toEqual(expected);
    });

    it('flags an example no grader test reads', () => {
      // ARRANGE
      const files = ['grade.ts', 'examples/read.md', 'examples/unread.md'];
      const source = "example('read.md')";

      // ACT
      const failures = unreadExamples('asks-workflow', files, source);

      // ASSERT
      expect(failures).toEqual(['asks-workflow: no test reads examples/unread.md']);
    });

    it('flags a code grader that contradicts the label of a labeled output', async () => {
      // ARRANGE
      const mislabeled: TestCase = {
        description: 'mislabeled',
        assert: [{ type: 'javascript', value: 'file://graders/code/asks-workflow/grade.ts' }],
        metadata: { proof: { passes: ['stops-at-migration.md'], fails: ['skips-profile.md'] } },
      };
      const contradicted = ['grade.ts on stops-at-migration.md', 'grade.ts on skips-profile.md'];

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
          { type: 'javascript', value: 'file://graders/code/asks-workflow/grade.ts' },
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
        assert: [{ type: 'javascript', value: 'file://graders/code/asks-workflow/grade.ts' }],
        metadata: {
          proof: {
            passes: [],
            fails: [
              { output: 'workflow-without-recommendation.md', grader: 'file://graders/code/asks-workflow/grade.ts' },
            ],
          },
        },
      };

      // ACT
      const { wrong } = await proofFailures('refine', aimedAtTheWrongOne);

      // ASSERT
      expect(wrong).toEqual([expect.stringContaining('grade.ts on workflow-without-recommendation.md')]);
    });

    it('flags an aimed fails entry whose grader the case does not use', async () => {
      // ARRANGE
      const stray: TestCase = {
        description: 'stray',
        assert: [{ type: 'javascript', value: 'file://graders/code/asks-workflow/grade.ts' }],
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
      // ARRANGE: asks-concern-choice.ts has no asks-concern-choice.test.ts
      const untested: TestCase = {
        description: 'untested',
        assert: [{ type: 'javascript', value: 'file://graders/code/asks-concern-choice.ts' }],
        metadata: { proof: { passes: [], fails: [] } },
      };

      // ACT
      const { wrong } = await proofFailures('refine', untested);

      // ASSERT
      expect(wrong).toEqual([expect.stringContaining('no asks-concern-choice.test.ts')]);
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
        assert: [{ type: 'javascript', value: 'file://graders/code/asks-workflow/grade.ts' }],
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
      const found = [casesOf(missing), namesOf(missing), misplacedGraders(missing), unmovedOf(missing)];

      // ASSERT
      expect(found).toEqual([[], [], [], []]);
    });
  });
});
