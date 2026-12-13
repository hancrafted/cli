/// <reference path="../rules.d.ts" />

// decision: HMOD-003 §1
// decision: HMOD-003 §2
const ADR_ID = 'HMOD-003';
const TYPES_FILE_RE = /\.types\.[cm]?tsx?$/;
const TEST_FILE_RE = /\.test\.[cm]?[jt]sx?$/;
const EXPORTED_TYPE_RE =
  /^export\s+(?:default\s+interface\b|(?:declare\s+)?(?:interface|enum|const\s+enum)\b|(?:declare\s+)?type\s+[A-Za-z_$])/;
const RUNTIME_EXPORT_RE =
  /^export\s+(?:default\s+(?!interface\b|type\b)|(?:declare\s+)?(?:async\s+)?(?:const|let|var|function|class)\b)/;
const RUNTIME_IMPORT_RE = /^import\s+(?!type\b)/;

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

function folderPattern(glob: string): string {
  return glob
    .split('/')
    .map((segment) => (segment === '*' ? '[^/]+' : segment.replace(/[.+?^${}()|[\]\\]/g, '\\$&')))
    .join('/');
}

function sitsInOrBesidePackage(file: string, packageGlob: string[]): boolean {
  return packageGlob.some((glob) => {
    const beside = glob.endsWith('/*') ? new RegExp(`^${folderPattern(glob.slice(0, -2))}/[^/]+$`) : null;
    return new RegExp(`^${folderPattern(glob)}/.+$`).test(file) || (beside?.test(file) ?? false);
  });
}

function problems(file: string, lines: string[]): { line: number; text: string }[] {
  const types = TYPES_FILE_RE.test(file);
  return lines.flatMap((text, index) => {
    const line = index + 1;
    if (!types && EXPORTED_TYPE_RE.test(text))
      return [{ line, text: 'An exported type declaration lives in a .types file — move it there and re-export it' }];
    if (types && RUNTIME_EXPORT_RE.test(text))
      return [{ line, text: 'A .types file exports no runtime value — move the value to a .pure or .impure file' }];
    if (types && RUNTIME_IMPORT_RE.test(text))
      return [{ line, text: 'A .types file takes only type-only imports — write import type' }];
    return [];
  });
}

export default {
  rules: {
    'hmod-types-placement': {
      description:
        'Inside a Package (a folder that packageGlob of harness.config.json names, default src/packages/*), every exported interface, type alias or enum lives in a .types file, and a .types file holds only declarations: no runtime export and no runtime import.',
      severity: 'error',
      async check(ctx) {
        const values = await projectValues(ctx);
        const packageGlob = packageGlobs(values.raw.packageGlob);
        for (const file of await governedFiles(ctx, values)) {
          if (!sitsInOrBesidePackage(file, packageGlob) || TEST_FILE_RE.test(file)) continue;
          for (const found of problems(file, (await ctx.readFile(file)).split('\n'))) {
            ctx.report.violation({
              message: `${found.text} (HMOD-003 [hmod-types-placement]).`,
              file,
              line: found.line,
            });
          }
        }
      },
    },
  },
} satisfies RuleSet;
