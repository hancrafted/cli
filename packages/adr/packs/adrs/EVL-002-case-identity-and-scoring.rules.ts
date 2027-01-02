/// <reference path="../rules.d.ts" />

const SUITE_IN_A_DEFAULT_PLACE = /^(?:.*?\/)??evals\/(?:skills\/[^/]+|harness\/smoke)\//;
const SUITE_WITH_A_CONFIG = /^.+\/(?=promptfooconfig\.yaml$)/;
const NO_SUITE = /(?:^|\/)(?:acceptance\/.|evals\/skills\/$)/;
const SUITE_DATA = /^(?:cases|fixtures|graders)\//;
const SUITE_FILE = /^cases\/([^/]+)\/\1\.json$/;
const ID_PATTERN = /^([A-Z]{2,4})[0-9]{2}$/;
const ID_SEPARATOR = ' · ';
const WHY_MAX_LENGTH = 200;
const SECOND_SENTENCE = /[.!?]\s+\S/;
const PROOF_OR_EXAMPLE_REFERENCE = /"proof"|labeled-outputs|examples\/|\/proof\//;

type Json = Record<string, unknown>;

interface SuiteFile {
  readonly evalFolder: string;
  readonly suite: string;
  readonly file: string;
}

interface ParsedSuite extends SuiteFile {
  readonly cases: unknown[];
}

const isMap = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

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

async function suiteFiles(ctx: RuleContext): Promise<SuiteFile[]> {
  return suitesIn(await filesOf(ctx)).flatMap(({ folder, files }) =>
    files.flatMap((file) => {
      const suite = SUITE_FILE.exec(file)?.[1];
      return suite === undefined ? [] : [{ evalFolder: folder, suite, file: `${folder}${file}` }];
    }),
  );
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

const metadataOf = (testCase: unknown): Json => (isMap(testCase) && isMap(testCase.metadata) ? testCase.metadata : {});
const idOf = (testCase: unknown): string | undefined => {
  const id = metadataOf(testCase).id;
  return typeof id === 'string' ? id : undefined;
};
const codeOf = (id: string | undefined): string | undefined => ID_PATTERN.exec(id ?? '')?.[1];

function whyProblem(why: unknown): string | undefined {
  if (typeof why !== 'string' || why.trim() === '') return 'has no metadata.why';
  if (why.includes('\n') || why.length > WHY_MAX_LENGTH || SECOND_SENTENCE.test(why)) {
    return `has a metadata.why that is not one sentence on one line of at most ${WHY_MAX_LENGTH} characters`;
  }
  return undefined;
}

function descriptionProblem(id: string | undefined, testCase: unknown): string | undefined {
  const opening = `${id ?? '<ID>'}${ID_SEPARATOR}`;
  const description = isMap(testCase) ? testCase.description : undefined;
  if (id !== undefined && typeof description === 'string' && description.startsWith(opening)) return undefined;
  return `has a description that does not open with "${opening}"`;
}

function caseIdentityProblems(suite: string, testCase: unknown, index: number): string[] {
  const id = idOf(testCase);
  const named = metadataOf(testCase).suite;
  return [
    codeOf(id) === undefined ? 'has a metadata.id that is not a suite code plus two digits, such as CAL01' : undefined,
    descriptionProblem(id, testCase),
    named === suite ? undefined : `has metadata.suite ${String(named)}, not ${suite}`,
    whyProblem(metadataOf(testCase).why),
  ]
    .filter((problem): problem is string => problem !== undefined)
    .map((problem) => `case ${id ?? `#${index + 1}`} ${problem}`);
}

const duplicates = (values: readonly string[]): Set<string> =>
  new Set(values.filter((value, index) => values.indexOf(value) !== index));

function evalProblems(suites: readonly ParsedSuite[]): { file: string; problem: string }[] {
  const codes = suites.map(({ cases }) => [...new Set(cases.flatMap((testCase) => codeOf(idOf(testCase)) ?? []))]);
  const sharedCodes = duplicates(codes.flat());
  const ids = suites.map(({ cases }) => [...new Set(cases.flatMap((testCase) => idOf(testCase) ?? []))]);
  const repeatedIds = new Set([
    ...duplicates(ids.flat()),
    ...suites.flatMap(({ cases }) => [...duplicates(cases.flatMap((testCase) => idOf(testCase) ?? []))]),
  ]);
  return suites.flatMap(({ file }, index) => [
    ...((codes[index] ?? []).length > 1 ? [{ file, problem: `mixes codes ${(codes[index] ?? []).join(', ')}` }] : []),
    ...(codes[index] ?? [])
      .filter((code) => sharedCodes.has(code))
      .map((code) => ({ file, problem: `shares code ${code} with another suite` })),
    ...(ids[index] ?? []).filter((id) => repeatedIds.has(id)).map((id) => ({ file, problem: `reuses ID ${id}` })),
  ]);
}

async function readSuites(ctx: RuleContext, files: readonly SuiteFile[]): Promise<(SuiteFile & { text: string })[]> {
  return Promise.all(files.map(async (entry) => ({ ...entry, text: await ctx.readFile(entry.file) })));
}

function assertionsOf(value: unknown): Json[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isMap).flatMap((assertion) => [assertion, ...assertionsOf(assertion.assert)]);
}

function reportSuiteFile(
  ctx: RuleContext,
  provenance: string,
  { file, problem }: { file: string; problem: string },
): void {
  ctx.report.violation({ message: `${file}: ${problem} ${provenance}.`, file });
}

export default {
  rules: {
    'case-identity': {
      description:
        'Each cases/<suite>/<suite>.json of a suite is a JSON array of cases. Each case has a metadata.id of a two-to-four-letter suite code plus two digits, a description that opens with "<ID> · ", a metadata.suite equal to its folder and a one-sentence, one-line metadata.why of at most 200 characters. Within one eval no ID repeats, each suite uses one code and no two suites share a code.',
      severity: 'error',
      async check(ctx) {
        const parsed: ParsedSuite[] = [];
        for (const entry of await readSuites(ctx, await suiteFiles(ctx))) {
          const cases = parse(entry.text);
          if (!Array.isArray(cases))
            reportSuiteFile(ctx, '(EVL-002 [case-identity])', {
              file: entry.file,
              problem: 'is not a JSON array of cases',
            });
          else parsed.push({ ...entry, cases });
        }
        for (const { file, suite, cases } of parsed) {
          for (const problem of cases.flatMap((testCase, index) => caseIdentityProblems(suite, testCase, index))) {
            reportSuiteFile(ctx, '(EVL-002 [case-identity])', { file, problem });
          }
        }
        for (const folder of new Set(parsed.map(({ evalFolder }) => evalFolder))) {
          const inFolder = parsed.filter(({ evalFolder }) => evalFolder === folder);
          for (const problem of evalProblems(inFolder)) reportSuiteFile(ctx, '(EVL-002 [case-identity])', problem);
        }
      },
    },
    'case-scoring': {
      description:
        'No assertion in a suite file, nested assert-set members included, sets weight to 0, which promptfoo scores as a pass, and no suite file holds "proof", labeled-outputs, examples/ or /proof/, so the proof index names the case and never the reverse.',
      severity: 'error',
      async check(ctx) {
        for (const { file, text } of await readSuites(ctx, await suiteFiles(ctx))) {
          const cases = parse(text);
          const weightless = Array.isArray(cases)
            ? cases.flatMap((testCase) => assertionsOf(isMap(testCase) ? testCase.assert : undefined))
            : [];
          for (const assertion of weightless.filter((candidate) => candidate.weight === 0)) {
            reportSuiteFile(ctx, '(EVL-002 [case-scoring])', {
              file,
              problem: `gives weight 0 to the ${String(assertion.type)} assertion`,
            });
          }
          if (PROOF_OR_EXAMPLE_REFERENCE.test(text)) {
            reportSuiteFile(ctx, '(EVL-002 [case-scoring])', {
              file,
              problem: 'references proof data, a labeled output or a grader example',
            });
          }
        }
      },
    },
  },
} satisfies RuleSet;
