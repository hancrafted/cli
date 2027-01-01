/// <reference path="../rules.d.ts" />

const SUITE_IN_A_DEFAULT_PLACE = /^(?:.*?\/)??evals\/(?:skills\/[^/]+|harness\/smoke)\//;
const SUITE_WITH_A_CONFIG = /^.+\/(?=promptfooconfig\.yaml$)/;
const NO_SUITE = /(?:^|\/)(?:acceptance\/.|evals\/skills\/$)/;
const SUITE_DATA = /^(?:cases|fixtures|graders)\//;
const LOOSE_FILE = /(?:^|\/)evals\/skills\/[^/]+$/;
const CONFIG = 'promptfooconfig.yaml';
const PARTS = ['cases', 'fixtures', 'graders'];
const CASES = 'cases/';
const PROOF = 'proof';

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

function looseFiles(files: readonly string[]): string[] {
  const suites = suitesIn(files);
  return files.filter(
    (file) => LOOSE_FILE.test(file) && !NO_SUITE.test(file) && !suites.some(({ folder }) => file.startsWith(folder)),
  );
}

function directEntries(files: readonly string[]): string[] {
  const entries = files.map((file) => {
    const slash = file.indexOf('/');
    return slash < 0 ? file : file.slice(0, slash + 1);
  });
  return [...new Set(entries)];
}

const isPart = (entry: string): boolean => entry === CONFIG || PARTS.some((part) => entry === `${part}/`);

function partProblems({ folder, files }: Suite): { message: string; file: string }[] {
  const missing = files.includes(CONFIG) ? [] : [{ message: `${folder} has no ${CONFIG}`, file: folder }];
  const extras = directEntries(files)
    .filter((entry) => !isPart(entry))
    .map((entry) => ({
      message: `${folder}${entry} is neither ${CONFIG} nor one of ${PARTS.map((part) => `${part}/`).join(', ')}`,
      file: `${folder}${entry}`,
    }));
  return [...missing, ...extras];
}

function suiteProblems(folder: string, suite: string, files: readonly string[]): { message: string; file: string }[] {
  const own = `${suite}.json`;
  const at = `${folder}${CASES}${suite}/`;
  const missing = files.includes(own) ? [] : [{ message: `${at} has no ${own}`, file: at }];
  const extras = directEntries(files)
    .filter((entry) => entry !== own && entry !== `${PROOF}/`)
    .map((entry) => ({ message: `${at}${entry} is neither ${own} nor ${PROOF}/`, file: `${at}${entry}` }));
  return [...missing, ...extras];
}

function casesProblems({ folder, files }: Suite): { message: string; file: string }[] {
  const cases = files.filter((file) => file.startsWith(CASES)).map((file) => file.slice(CASES.length));
  const loose = cases
    .filter((file) => !file.includes('/'))
    .map((file) => ({ message: `${folder}${CASES}${file} sits loose in ${CASES}`, file: `${folder}${CASES}${file}` }));
  const suites = new Map<string, string[]>();
  for (const file of cases.filter((path) => path.includes('/'))) {
    const [suite = '', ...rest] = file.split('/');
    suites.set(suite, [...(suites.get(suite) ?? []), rest.join('/')]);
  }
  return [...loose, ...[...suites].flatMap(([suite, inner]) => suiteProblems(folder, suite, inner))];
}

export default {
  rules: {
    'eval-parts': {
      description:
        'evals/skills/ holds only skill folders. Each skill folder in it, evals/harness/smoke/ and each other folder with a promptfooconfig.yaml outside acceptance/ holds that file with nothing beside it but cases/, fixtures/ and graders/. A test, a committed run result or a hidden file beside them fails; ignored run results never reach the check.',
      severity: 'error',
      async check(ctx) {
        const files = await filesOf(ctx);
        for (const file of looseFiles(files)) {
          ctx.report.violation({
            message: `${file} sits directly in evals/skills/, which holds only skill folders (EVL-001 [eval-parts]).`,
            file,
          });
        }
        for (const { message, file } of suitesIn(files).flatMap(partProblems)) {
          ctx.report.violation({ message: `${message} (EVL-001 [eval-parts]).`, file });
        }
      },
    },
    'suite-files': {
      description:
        'Each direct entry of cases/ in a suite is a suite folder that holds <suite>.json and may hold proof/, and nothing else, so the case glob cases/*/*.json finds every suite and no proof round.',
      severity: 'error',
      async check(ctx) {
        for (const { message, file } of suitesIn(await filesOf(ctx)).flatMap(casesProblems)) {
          ctx.report.violation({ message: `${message} (EVL-001 [suite-files]).`, file });
        }
      },
    },
  },
} satisfies RuleSet;
