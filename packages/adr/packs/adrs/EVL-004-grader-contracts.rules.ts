/// <reference path="../rules.d.ts" />

const SUITE_IN_A_DEFAULT_PLACE = /^(?:.*?\/)??evals\/(?:skills\/[^/]+|harness\/smoke)\//;
const SUITE_WITH_A_CONFIG = /^.+\/(?=promptfooconfig\.yaml$)/;
const NO_SUITE = /(?:^|\/)(?:acceptance\/.|evals\/skills\/$)/;
const SUITE_DATA = /^(?:cases|fixtures|graders)\//;
const SHARED_ROOT = /^(?:.*?\/)??evals\/(?:harness|shared)\/graders\//;
const GRADERS = 'graders/';
const SUITE_FILE = /^cases\/([^/]+)\/\1\.json$/;
const FILE_PREFIX = 'file://';
const FUNCTION_SUFFIX = /:[A-Za-z_$][\w$]*$/;
const EXAMPLES = 'examples/';
const HELPERS = 'lib';
const CODE_TEST = 'grade.test.ts';
const SHARED_CONTRACT = ['grader.types.ts', 'verdict.pure.ts', 'verdict.pure.test.ts'];
const KIND_FILES: Readonly<Record<string, readonly string[]>> = {
  code: ['grade.ts', CODE_TEST],
  'llm-judge': ['rubric.md', 'rubric.test.ts', 'rubric.live.test.ts'],
  human: ['instructions.md', 'instructions.test.ts'],
};
const KEBAB_CASE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const NEGATION_WORDS = ['no', 'not'];
const DENY_LIST = ['fresh', 'stale', 'salt', 'recorded'];
const CASE_OPENINGS = ['passes when ', 'fails when '];
const CASE_TITLE = /^\s*(?:it|test)(?:\.(?!each\b)\w+)*(?:\.each(?:\([\s\S]*?\)|`[\s\S]*?`))?\(\s*(['"`])(.*?)\1/gm;

type Json = Record<string, unknown>;
type GraderFolder = { root: string; kind: string; name: string; files: string[] };
type Problem = { file: string; message: string };

const isMap = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

type Suite = { folder: string; files: string[] };

function suitesIn(files: readonly string[]): Suite[] {
  const found = files.flatMap(
    (file) => (SUITE_IN_A_DEFAULT_PLACE.exec(file) ?? SUITE_WITH_A_CONFIG.exec(file))?.[0] ?? [],
  );
  const folders = [...new Set(found)].filter((folder) => !NO_SUITE.test(folder));
  const isData = (folder: string): boolean =>
    folders.some((suite) => folder.startsWith(suite) && SUITE_DATA.test(folder.slice(suite.length)));
  const inside = (folder: string): string[] =>
    files.filter((file) => file.startsWith(folder)).map((file) => file.slice(folder.length));
  return folders.filter((folder) => !isData(folder)).map((folder) => ({ folder, files: inside(folder) }));
}

const filesOf = async (ctx: RuleContext): Promise<string[]> => (await ctx.glob('**/*')).sort();

type GraderPlace = { root: string; relative: string; shared: boolean };

function graderPlaces(files: readonly string[]): GraderPlace[] {
  const suites = suitesIn(files);
  const isShared = (root: string): boolean =>
    !NO_SUITE.test(root) && !suites.some(({ folder }) => root.startsWith(folder));
  const shared = new Set(files.flatMap((file) => SHARED_ROOT.exec(file)?.[0] ?? []).filter(isShared));
  return [...suites.map(({ folder }) => `${folder}${GRADERS}`), ...shared].flatMap((root) =>
    files
      .filter((file) => file.startsWith(root))
      .map((file) => ({ root, relative: file.slice(root.length), shared: shared.has(root) })),
  );
}

type Placement = Problem | 'allowed' | 'grader';

const problemAt = (file: string, reason: string): Problem => ({ file, message: `${file} ${reason}` });

function supportPlacement({ root, relative, shared }: GraderPlace): Placement {
  const at = `${root}${relative}`;
  if (!relative.includes('/')) {
    return shared && SHARED_CONTRACT.includes(relative) ? 'allowed' : problemAt(at, `sits loose in ${GRADERS}`);
  }
  return relative.endsWith('.ts') ? 'allowed' : problemAt(at, 'is not a TypeScript helper');
}

function placement(place: GraderPlace): Placement {
  const [kind = '', name = '', ...rest] = place.relative.split('/');
  if (name === '' || kind === HELPERS) return supportPlacement(place);
  if (KIND_FILES[kind] === undefined)
    return problemAt(`${place.root}${kind}/`, 'is not a grader kind: code, llm-judge or human');
  return rest.length === 0 ? problemAt(`${place.root}${place.relative}`, 'sits outside a grader folder') : 'grader';
}

function layout(files: readonly string[]): { folders: GraderFolder[]; problems: Problem[] } {
  const folders = new Map<string, GraderFolder>();
  const problems = new Map<string, Problem>();
  for (const place of graderPlaces(files)) {
    const placed = placement(place);
    if (typeof placed !== 'string') problems.set(placed.file, placed);
    if (placed !== 'grader') continue;
    const [kind = '', name = '', ...rest] = place.relative.split('/');
    const folder = folders.get(`${place.root}${kind}/${name}`) ?? { root: place.root, kind, name, files: [] };
    folders.set(`${place.root}${kind}/${name}`, { ...folder, files: [...folder.files, rest.join('/')] });
  }
  return { folders: [...folders.values()], problems: [...problems.values()] };
}

function graderNameProblems(name: string): string[] {
  return [
    KEBAB_CASE.test(name) ? undefined : 'its name is not kebab-case',
    name.split('-').some((word) => NEGATION_WORDS.includes(word)) ? 'its name holds the word no or not' : undefined,
    DENY_LIST.includes(name) ? `its name ${name} is on the deny-list` : undefined,
  ].filter((problem): problem is string => problem !== undefined);
}

function folderProblems({ root, kind, name, files }: GraderFolder): Problem[] {
  const needed = KIND_FILES[kind] ?? [];
  const allowed = (file: string): boolean => needed.includes(file) || file.startsWith(EXAMPLES);
  const at = `${root}${kind}/${name}/`;
  return [
    ...needed.filter((file) => !files.includes(file)).map((file) => `it has no ${file}`),
    files.some((file) => file.startsWith(EXAMPLES)) ? undefined : `it has no ${EXAMPLES}`,
    ...files.filter((file) => !allowed(file)).map((file) => `${file} is not its entry, a test or an example`),
    ...graderNameProblems(name),
  ]
    .filter((problem): problem is string => problem !== undefined)
    .map((problem) => ({ file: at, message: `${at}: ${problem}` }));
}

function caseTitleProblems(name: string, source: string): string[] {
  const titles = [...source.matchAll(CASE_TITLE)].map((match) => match[2] ?? '');
  const named = new RegExp(
    `\\bdescribe\\(\\s*(['"\`])(?:success|failure|edge) cases\\1[\\s\\S]*?\\bdescribe\\(\\s*(['"\`])${escapeRegExp(name)}\\2`,
  ).test(source);
  return [
    named ? undefined : `has no describe named ${name} inside a success, failure or edge cases block`,
    ...titles
      .filter((title) => !CASE_OPENINGS.some((opening) => title.startsWith(opening)))
      .map((title) => `has case "${title}", which opens with neither "passes when" nor "fails when"`),
    ...CASE_OPENINGS.filter((opening) => !titles.some((title) => title.startsWith(opening))).map(
      (opening) => `has no case that opens with "${opening.trim()}"`,
    ),
  ].filter((problem): problem is string => problem !== undefined);
}

function unreadExamples(files: readonly string[], source: string): string[] {
  return files
    .filter((file) => file.startsWith(EXAMPLES))
    .map((file) => file.split('/').at(-1) ?? file)
    .filter((example) => !new RegExp(`(['"\`])(?:${EXAMPLES})?${escapeRegExp(example)}\\1`).test(source))
    .map((example) => `reads no ${EXAMPLES}${example} by its complete quoted name`);
}

function resolve(folder: string, reference: string): string | undefined {
  const target = reference.slice(FILE_PREFIX.length).replace(FUNCTION_SUFFIX, '');
  if (target.startsWith('/')) return undefined;
  const segments: string[] = folder.split('/').filter(Boolean);
  for (const segment of target.split('/').filter((part) => part !== '.' && part !== '')) {
    if (segment !== '..') segments.push(segment);
    else if (segments.pop() === undefined) return undefined;
  }
  return segments.join('/');
}

function assertionsOf(value: unknown): Json[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isMap).flatMap((assertion) => [assertion, ...assertionsOf(assertion.assert)]);
}

function referencesOf(testCase: unknown): { label: string; value: unknown }[] {
  if (!isMap(testCase)) return [];
  const graders = assertionsOf(testCase.assert)
    .filter(({ value }) => typeof value === 'string' && value.startsWith(FILE_PREFIX))
    .map(({ value }) => ({ label: 'assertion', value }));
  const rubric =
    isMap(testCase.vars) && 'rubric' in testCase.vars ? [{ label: 'vars.rubric', value: testCase.vars.rubric }] : [];
  return [...graders, ...rubric];
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function referenceProblems(ctx: RuleContext, files: readonly string[]): Promise<Problem[]> {
  const known = new Set(files);
  const suites = suitesIn(files);
  const isSound = (own: string, value: unknown): boolean => {
    const target = typeof value === 'string' && value.startsWith(FILE_PREFIX) ? resolve(own, value) : undefined;
    if (target === undefined || !known.has(target)) return false;
    const isShared = target.includes(`/${GRADERS}`) && !suites.some(({ folder }) => target.startsWith(folder));
    return target.startsWith(own) || isShared;
  };
  const problemsOf = async (own: string, file: string): Promise<Problem[]> => {
    const cases = parse(await ctx.readFile(file));
    const references = (Array.isArray(cases) ? cases : []).flatMap(referencesOf);
    const reason = `is not a file:// path to a file in ${own} or in the graders/ of a shared folder`;
    return references
      .filter(({ value }) => !isSound(own, value))
      .map(({ label, value }) => ({ file, message: `${file}: the ${label} ${String(value)} ${reason}` }));
  };
  const problems = suites.flatMap(({ folder, files: inside }) =>
    inside.filter((file) => SUITE_FILE.test(file)).map((file) => problemsOf(folder, `${folder}${file}`)),
  );
  return (await Promise.all(problems)).flat();
}

async function exampleProblems(ctx: RuleContext, { root, kind, name, files }: GraderFolder): Promise<Problem[]> {
  const file = `${root}${kind}/${name}/${CODE_TEST}`;
  const source = await ctx.readFile(file);
  return [...caseTitleProblems(name, source), ...unreadExamples(files, source)].map((problem) => ({
    file,
    message: `${file} ${problem}`,
  }));
}

function reportGrader(ctx: RuleContext, provenance: string, { file, message }: Problem): void {
  ctx.report.violation({ message: `${message} ${provenance}.`, file });
}

export default {
  rules: {
    'grader-folders': {
      description:
        'Every grader under the graders/ of a suite, in evals/harness/graders/ or in evals/shared/graders/ sits in graders/<kind>/<name>/ for kind code, llm-judge or human, with a kebab-case name that holds no word no or not and is not fresh, stale, salt or recorded. The folder holds its entry, its tests and at least one examples/ file, and nothing else; graders/lib/ holds only TypeScript helpers, a suite holds no file directly in graders/, and a shared graders/ holds directly only grader.types.ts, verdict.pure.ts and verdict.pure.test.ts.',
      severity: 'error',
      async check(ctx) {
        const { folders, problems } = layout(await filesOf(ctx));
        for (const problem of [...problems, ...folders.flatMap(folderProblems)])
          reportGrader(ctx, '(EVL-004 [grader-folders])', problem);
      },
    },
    'grader-examples': {
      description:
        'Every code grader test nests a describe named for its grader inside a success, failure or edge cases block, opens every case title with "passes when " or "fails when ", uses both openings, and names each examples/ file as a complete quoted string, with or without examples/ before it.',
      severity: 'error',
      async check(ctx) {
        const { folders } = layout(await filesOf(ctx));
        for (const folder of folders.filter(({ kind, files }) => kind === 'code' && files.includes(CODE_TEST))) {
          for (const problem of await exampleProblems(ctx, folder))
            reportGrader(ctx, '(EVL-004 [grader-examples])', problem);
        }
      },
    },
    'grader-references': {
      description:
        'Each file:// assertion value, nested assert-set members included, and each vars.rubric in a suite file resolves to an existing file inside the same suite or in the graders/ of a folder that belongs to no suite, and a vars.rubric starts with file://.',
      severity: 'error',
      async check(ctx) {
        for (const problem of await referenceProblems(ctx, await filesOf(ctx)))
          reportGrader(ctx, '(EVL-004 [grader-references])', problem);
      },
    },
  },
} satisfies RuleSet;
