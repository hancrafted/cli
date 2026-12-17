/// <reference path="../rules.d.ts" />

const EVAL_ROOT = /^((?:.*?\/)??evals\/)(skills|harness\/smoke)\/(.+)$/;
const SHARED_ROOT = /^((?:.*?\/)??evals\/harness\/graders\/)(.+)$/;
const GLOBS = ['**/evals/skills/**', '**/evals/harness/smoke/**', '**/evals/harness/graders/**'];
const GRADERS = 'graders/';
const SHARED_GRADERS = 'harness/graders/';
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
type EvalFile = { folder: string; shared: string; relative: string };
type GraderFolder = { root: string; kind: string; name: string; files: string[] };
type Problem = { file: string; message: string };

const isMap = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);
const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function locateEvalFile(file: string): EvalFile | undefined {
  const match = EVAL_ROOT.exec(file);
  if (match === null) return undefined;
  const [, base = '', place = '', rest = ''] = match;
  const shared = `${base}${SHARED_GRADERS}`;
  if (place !== 'skills') return { folder: `${base}${place}/`, shared, relative: rest };
  const slash = rest.indexOf('/');
  return slash < 0
    ? undefined
    : { folder: `${base}skills/${rest.slice(0, slash)}/`, shared, relative: rest.slice(slash + 1) };
}

async function listEvalFiles(ctx: RuleContext): Promise<string[]> {
  return [...new Set((await Promise.all(GLOBS.map((glob) => ctx.glob(glob)))).flat())].sort();
}

function graderPlace(file: string): { root: string; relative: string; shared?: boolean } | undefined {
  if (EVAL_ROOT.test(file)) {
    const located = locateEvalFile(file);
    if (located === undefined || !located.relative.startsWith(GRADERS)) return undefined;
    return { root: `${located.folder}${GRADERS}`, relative: located.relative.slice(GRADERS.length) };
  }
  const shared = SHARED_ROOT.exec(file);
  return shared === null ? undefined : { root: shared[1] ?? '', relative: shared[2] ?? '', shared: true };
}

type GraderPlace = NonNullable<ReturnType<typeof graderPlace>>;
type Placement = Problem | 'allowed' | 'grader';

const problemAt = (file: string, reason: string): Problem => ({ file, message: `${file} ${reason}` });

function supportPlacement({ root, relative, shared }: GraderPlace): Placement {
  const at = `${root}${relative}`;
  if (!relative.includes('/')) {
    return shared === true && SHARED_CONTRACT.includes(relative)
      ? 'allowed'
      : problemAt(at, `sits loose in ${GRADERS}`);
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
  for (const place of files.flatMap((file) => graderPlace(file) ?? [])) {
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

function suiteReferenceProblems(
  { located, file, text }: { located: EvalFile; file: string; text: string },
  known: ReadonlySet<string>,
): Problem[] {
  const cases = parse(text);
  const target = (value: unknown): string | undefined =>
    typeof value === 'string' && value.startsWith(FILE_PREFIX) ? resolve(located.folder, value) : undefined;
  const inside = (value: unknown): boolean => {
    const resolved = target(value) ?? '';
    return known.has(resolved) && [located.folder, located.shared].some((root) => resolved.startsWith(root));
  };
  return (Array.isArray(cases) ? cases : [])
    .flatMap(referencesOf)
    .filter(({ value }) => !inside(value))
    .map(({ label, value }) => ({
      file,
      message: `${file}: the ${label} ${String(value)} is not a file:// path to a file in ${located.folder} or ${located.shared}`,
    }));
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
        'Every grader under the graders/ of a skill eval, of the smoke suite or of evals/harness/graders/ sits in graders/<kind>/<name>/ for kind code, llm-judge or human, with a kebab-case name that holds no word no or not and is not fresh, stale, salt or recorded. The folder holds its entry, its tests and at least one examples/ file, and nothing else; graders/lib/ holds only TypeScript helpers, a skill eval or smoke suite holds no file directly in graders/, and evals/harness/graders/ holds directly only grader.types.ts, verdict.pure.ts and verdict.pure.test.ts.',
      severity: 'error',
      async check(ctx) {
        const { folders, problems } = layout(await listEvalFiles(ctx));
        for (const problem of [...problems, ...folders.flatMap(folderProblems)])
          reportGrader(ctx, '(EVL-004 [grader-folders])', problem);
      },
    },
    'grader-examples': {
      description:
        'Every code grader test nests a describe named for its grader inside a success, failure or edge cases block, opens every case title with "passes when " or "fails when ", uses both openings, and names each examples/ file as a complete quoted string, with or without examples/ before it.',
      severity: 'error',
      async check(ctx) {
        const { folders } = layout(await listEvalFiles(ctx));
        for (const folder of folders.filter(({ kind, files }) => kind === 'code' && files.includes(CODE_TEST))) {
          for (const problem of await exampleProblems(ctx, folder))
            reportGrader(ctx, '(EVL-004 [grader-examples])', problem);
        }
      },
    },
    'grader-references': {
      description:
        'Each file:// assertion value, nested assert-set members included, and each vars.rubric in a suite file resolves to an existing file inside the same eval or the shared evals/harness/graders/, and a vars.rubric starts with file://.',
      severity: 'error',
      async check(ctx) {
        const files = await listEvalFiles(ctx);
        const known = new Set(files);
        for (const file of files) {
          const located = locateEvalFile(file);
          if (located === undefined || !SUITE_FILE.test(located.relative)) continue;
          const problems = suiteReferenceProblems({ located, file, text: await ctx.readFile(file) }, known);
          for (const problem of problems) reportGrader(ctx, '(EVL-004 [grader-references])', problem);
        }
      },
    },
  },
} satisfies RuleSet;
