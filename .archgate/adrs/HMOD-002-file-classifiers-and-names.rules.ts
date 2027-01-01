/// <reference path="../rules.d.ts" />

// decision: HMOD-002 §1
// decision: HMOD-002 §2
const ADR_ID = 'HMOD-002';
const KEBAB = '[a-z0-9]+(?:-[a-z0-9]+)*';
const EXTENSION = '(?:ts|tsx|mts|cts|js|jsx|mjs|cjs)';
const KEBAB_RE = new RegExp(`^${KEBAB}$`);
const ENTRY_POINT_RE = new RegExp(`^${KEBAB}\\.${EXTENSION}$`);
const INTERNAL_RE = new RegExp(`^${KEBAB}\\.(?:pure|impure|types|testing|test|slow\\.test|build\\.test|acceptance\\.test|live\\.test)\\.${EXTENSION}$`);
const GENERATED_RE = /\.generated\./;
const MECHANISM_NAMES = new Set(['utils', 'util', 'common', 'helpers', 'helper', 'misc']);

const CONFIG_FILE = 'harness.config.json';
const DEFAULT_SOURCE_GLOBS = ['src/**/*.ts'];

interface ProjectValues {
  raw: Record<string, unknown>;
  sourceGlobs: string[];
  exempt: string[];
}

function stringList(value: unknown, label: string, fallback: string[]): string[] {
  if (value === undefined) return fallback;
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) return value;
  throw new Error(`${CONFIG_FILE}: "${label}" must be a list of strings`);
}

function exemptionsOf(raw: Record<string, unknown>): Record<string, unknown> {
  const value = raw.adrExemptions ?? {};
  if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value as Record<string, unknown>;
  throw new Error(`${CONFIG_FILE}: "adrExemptions" must map each ADR id to a list of globs`);
}

async function readConfigOrEmpty(ctx: RuleContext): Promise<Record<string, unknown>> {
  let text: string;
  try {
    text = await ctx.readFile(CONFIG_FILE);
  } catch {
    return {};
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    throw new Error(`${CONFIG_FILE}: ${error instanceof Error ? error.message : String(error)}`, { cause: error });
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new Error(`${CONFIG_FILE}: expected a JSON object`);
  }
  return raw as Record<string, unknown>;
}

async function projectValues(ctx: RuleContext): Promise<ProjectValues> {
  const raw = await readConfigOrEmpty(ctx);
  const exemptions = exemptionsOf(raw);
  return {
    raw,
    sourceGlobs: stringList(raw.sourceGlobs, 'sourceGlobs', DEFAULT_SOURCE_GLOBS),
    exempt: stringList(exemptions[ADR_ID], `adrExemptions.${ADR_ID}`, []),
  };
}

function withoutDotSlash(path: string): string {
  return path.replace(/^(?:\.\/)+/, '');
}

async function globAll(ctx: RuleContext, globs: string[]): Promise<Set<string>> {
  return new Set((await Promise.all(globs.map((glob) => ctx.glob(withoutDotSlash(glob))))).flat());
}

async function governedFiles(ctx: RuleContext, values: ProjectValues): Promise<string[]> {
  const exempt = await globAll(ctx, values.exempt);
  return [...(await globAll(ctx, values.sourceGlobs))].filter((file) => !exempt.has(file)).sort();
}

const DEFAULT_PACKAGE_GLOB = ['src/packages/*'];
const GLOB_SYNTAX_RE = /[*?{}[\]]/;

function folderGlob(glob: string): string {
  const folder = withoutDotSlash(glob).replace(/\/+$/, '');
  const odd = folder
    .split('/')
    .find((segment) => segment === '' || segment.startsWith('!') || (segment !== '*' && GLOB_SYNTAX_RE.test(segment)));
  if (odd === undefined) return folder;
  throw new Error(
    `${CONFIG_FILE}: "packageGlob" entry "${glob}" must be a path of folder names where "*" alone stands for any one folder name, and "${odd}" is not one`,
  );
}

function packageGlobs(value: unknown): string[] {
  if (value === undefined) return DEFAULT_PACKAGE_GLOB;
  const list = typeof value === 'string' ? [value] : value;
  if (Array.isArray(list) && list.length > 0 && list.every((item) => typeof item === 'string')) {
    return list.map(folderGlob);
  }
  throw new Error(`${CONFIG_FILE}: "packageGlob" must be a folder glob or a non-empty list of them`);
}

interface Located {
  names: string[];
  relative: string;
  beside: boolean;
}

function folderCapture(glob: string): string {
  return glob
    .split('/')
    .map((segment) => (segment === '*' ? '([^/]+)' : segment.replace(/[.+?^${}()|[\]\\]/g, '\\$&')))
    .join('/');
}

function locate(file: string, packageGlob: string[]): Located | null {
  const found = packageGlob.flatMap((glob) => {
    const match = new RegExp(`^${folderCapture(glob)}/(.+)$`).exec(file);
    return match ? [{ names: match.slice(1, -1), relative: match[match.length - 1], beside: false }] : [];
  });
  const inside = found.sort((a, b) => a.relative.length - b.relative.length)[0];
  if (inside) return inside;
  const beside = packageGlob.flatMap((glob) => {
    const match = glob.endsWith('/*') ? new RegExp(`^${folderCapture(glob.slice(0, -2))}/([^/]+)$`).exec(file) : null;
    return match ? [{ names: match.slice(1, -1), relative: match[match.length - 1], beside: true }] : [];
  });
  return beside[0] ?? null;
}

const mechanismProblem = (name: string): string | null =>
  MECHANISM_NAMES.has(name.split('.')[0]) ? `'${name}' names a mechanism — name the file after its subject` : null;

function shapeProblem(name: string, atPackageRoot: boolean): string | null {
  if (atPackageRoot) {
    return ENTRY_POINT_RE.test(name)
      ? null
      : `Package root file '${name}' is an entry point: kebab-case with no classifier`;
  }
  return INTERNAL_RE.test(name)
    ? null
    : `'${name}' needs exactly one classifier: .pure, .impure, .types, .testing or .test (lanes: .slow.test, .build.test, .acceptance.test, .live.test)`;
}

function nameProblem({ names, relative, beside }: Located): string | null {
  const parts = relative.split('/');
  const name = parts[parts.length - 1];
  const inside = parts.slice(0, -1);
  if (beside) return mechanismProblem(name);
  const badFolder = [...names, ...inside].find((folder) => !KEBAB_RE.test(folder) || MECHANISM_NAMES.has(folder));
  if (badFolder) return `folder '${badFolder}' must be a kebab-case subject name, never a mechanism like utils`;
  return mechanismProblem(name) ?? shapeProblem(name, inside.length === 0);
}

export default {
  rules: {
    'hmod-file-names': {
      description:
        'Inside a Package (a folder that packageGlob of harness.config.json names, default src/packages/*), a root file is a kebab-case entry point with no classifier; every deeper file carries exactly one classifier (.pure, .impure, .types, .testing, .test, with the .slow/.build/.acceptance/.live test lanes); every name is kebab-case and names a subject, never utils, common, helpers or misc.',
      severity: 'error',
      async check(ctx) {
        const values = await projectValues(ctx);
        const packageGlob = packageGlobs(values.raw.packageGlob);
        for (const file of (await governedFiles(ctx, values)).filter((path) => !GENERATED_RE.test(path))) {
          const located = locate(file, packageGlob);
          const problem = located && nameProblem(located);
          if (!problem) continue;
          ctx.report.violation({ message: `${problem} (HMOD-002 [hmod-file-names]).`, file });
        }
      },
    },
  },
} satisfies RuleSet;
