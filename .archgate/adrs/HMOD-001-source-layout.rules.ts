/// <reference path="../rules.d.ts" />

// decision: HMOD-001 §1
const ADR_ID = 'HMOD-001';
const SOURCE_FOLDER_RE = /(?:^|\/)src\//;
const KEBAB_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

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
  return new Set((await Promise.all(globs.map((glob) => ctx.glob(glob)))).flat().map(withoutDotSlash));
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

function packageMatcher(glob: string): RegExp {
  const segments = glob
    .split('/')
    .map((segment) => (segment === '*' ? '([^/]+)' : segment.replace(/[.+?^${}()|[\]\\]/g, '\\$&')));
  return new RegExp(`^${segments.join('/')}/(.+)$`);
}

function sitsInKebabPackage(file: string, packageGlob: string[]): boolean {
  return packageGlob.some((glob) => {
    const match = packageMatcher(glob).exec(file);
    return match !== null && match.slice(1, -1).every((name) => KEBAB_RE.test(name));
  });
}

export default {
  rules: {
    'hmod-source-layout': {
      description:
        'Every governed file under a src/ folder sits inside a Package: a kebab-case folder that the packageGlob of harness.config.json (default src/packages/*) names; a source file beside the Packages fails.',
      severity: 'error',
      async check(ctx) {
        const values = await projectValues(ctx);
        const packageGlob = packageGlobs(values.raw.packageGlob);
        for (const file of await governedFiles(ctx, values)) {
          if (!SOURCE_FOLDER_RE.test(file) || sitsInKebabPackage(file, packageGlob)) continue;
          ctx.report.violation({
            message: `'${file}' sits outside a Package — move it into a kebab-case folder that packageGlob names (${packageGlob.join(', ')}) (HMOD-001 [hmod-source-layout]).`,
            file,
          });
        }
      },
    },
  },
} satisfies RuleSet;
