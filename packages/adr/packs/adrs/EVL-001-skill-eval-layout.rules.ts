/// <reference path="../rules.d.ts" />

const EVAL_ROOT = /^((?:.*?\/)??evals\/)(skills|harness\/smoke)\/(.+)$/;
const EVAL_GLOBS = ['**/evals/skills/**', '**/evals/harness/smoke/**'];
const CONFIG = 'promptfooconfig.yaml';
const PARTS = ['cases', 'fixtures', 'graders'];
const CASES = 'cases/';
const PROOF = 'proof';

interface EvalTree {
  readonly folder: string;
  readonly files: string[];
}

interface Located {
  readonly folder?: string;
  readonly relative?: string;
  readonly loose?: string;
}

function locateEvalEntry(file: string): Located | undefined {
  const match = EVAL_ROOT.exec(file);
  if (match === null) return undefined;
  const [, base = '', place = '', rest = ''] = match;
  if (place !== 'skills') return { folder: `${base}${place}/`, relative: rest };
  const slash = rest.indexOf('/');
  if (slash < 0) return { loose: file };
  return { folder: `${base}skills/${rest.slice(0, slash)}/`, relative: rest.slice(slash + 1) };
}

async function discoverEvalTrees(ctx: RuleContext): Promise<{ loose: string[]; trees: EvalTree[] }> {
  const found = new Set((await Promise.all(EVAL_GLOBS.map((glob) => ctx.glob(glob)))).flat());
  const loose: string[] = [];
  const trees = new Map<string, string[]>();
  for (const located of [...found].sort().flatMap((file) => locateEvalEntry(file) ?? [])) {
    if (located.loose !== undefined) loose.push(located.loose);
    if (located.folder !== undefined)
      trees.set(located.folder, [...(trees.get(located.folder) ?? []), located.relative ?? '']);
  }
  return { loose, trees: [...trees].map(([folder, files]) => ({ folder, files })) };
}

function directEntries(files: readonly string[]): string[] {
  const entries = files.map((file) => {
    const slash = file.indexOf('/');
    return slash < 0 ? file : file.slice(0, slash + 1);
  });
  return [...new Set(entries)];
}

const isPart = (entry: string): boolean => entry === CONFIG || PARTS.some((part) => entry === `${part}/`);

function partProblems({ folder, files }: EvalTree): { message: string; file: string }[] {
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

function casesProblems({ folder, files }: EvalTree): { message: string; file: string }[] {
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
        'evals/skills/ holds only skill folders, and each skill folder and evals/harness/smoke/ holds promptfooconfig.yaml with nothing beside it but cases/, fixtures/ and graders/. A test, a committed run result or a hidden file beside them fails; ignored run results never reach the check.',
      severity: 'error',
      async check(ctx) {
        const { loose, trees } = await discoverEvalTrees(ctx);
        for (const file of loose) {
          ctx.report.violation({
            message: `${file} sits directly in evals/skills/, which holds only skill folders (EVL-001 [eval-parts]).`,
            file,
          });
        }
        for (const { message, file } of trees.flatMap(partProblems)) {
          ctx.report.violation({ message: `${message} (EVL-001 [eval-parts]).`, file });
        }
      },
    },
    'suite-files': {
      description:
        'Each direct entry of cases/ in a skill eval or the smoke suite is a suite folder that holds <suite>.json and may hold proof/, and nothing else, so the case glob cases/*/*.json finds every suite and no proof round.',
      severity: 'error',
      async check(ctx) {
        const { trees } = await discoverEvalTrees(ctx);
        for (const { message, file } of trees.flatMap(casesProblems)) {
          ctx.report.violation({ message: `${message} (EVL-001 [suite-files]).`, file });
        }
      },
    },
  },
} satisfies RuleSet;
