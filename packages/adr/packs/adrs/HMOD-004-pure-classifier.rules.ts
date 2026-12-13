/// <reference path="../rules.d.ts" />

// decision: HMOD-004 §2
const ADR_ID = 'HMOD-004';
const PURE_FILE_RE = /\.pure\.[cm]?[jt]sx?$/;
const COMMENT_LINE_RE = /^\s*(?:\/\/|\/\*|\*)/;
const AMBIENT_READS: { pattern: RegExp; what: string }[] = [
  { pattern: /\bMath\.random\b/, what: 'ambient randomness' },
  { pattern: /\bDate\.now\b|\bperformance\.now\b|\bnew Date\s*\(\s*\)/, what: 'a clock read' },
  { pattern: /\bnew Date\s*\(\s*\.\.\./, what: 'a Date constructor with a hidden arity' },
  {
    pattern:
      /\.(?:getFullYear|getMonth|getDate|getDay|getHours|getMinutes|getSeconds|getMilliseconds|getTimezoneOffset|toLocale\w*)\s*\(/,
    what: 'a host time zone or locale read',
  },
  { pattern: /\bIntl\.|\bglobalThis\b|\bprocess\.|\bwindow\.|\bReflect\.construct\b/, what: 'a host read' },
  { pattern: /\b(?:Math|Date)\s*\[|=\s*(?:Math|Date)\s*;/, what: 'an evasion of the Math or Date bans' },
  { pattern: /\b(?:path|posix|win32)\.resolve\b/, what: 'a working-directory read (path.resolve)' },
];
const RESOLVE_IMPORT_RE = /\bimport\s*\{[^}]*\bresolve\b[^}]*\}\s*from\s*['"](?:node:)?path\b/g;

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

export default {
  rules: {
    'pure-no-ambient-reads': {
      description:
        'A .pure file reads nothing its arguments do not supply: no Math.random, clock read, local-time or locale accessor, host global, path.resolve, or an alias or computed member that evades those bans. The rest of Math and the pure functions of node:path are admitted.',
      severity: 'error',
      async check(ctx) {
        const values = await projectValues(ctx);
        for (const file of (await governedFiles(ctx, values)).filter((path) => PURE_FILE_RE.test(path))) {
          const source = await ctx.readFile(file);
          for (const found of source.matchAll(RESOLVE_IMPORT_RE)) {
            ctx.report.violation({
              message: `'resolve' imported from node:path is a working-directory read — take the resolved path as an argument (HMOD-004 [pure-no-ambient-reads]).`,
              file,
              line: source.slice(0, found.index).split('\n').length,
            });
          }
          source.split('\n').forEach((text, index) => {
            if (COMMENT_LINE_RE.test(text)) return;
            for (const { pattern, what } of AMBIENT_READS) {
              const match = pattern.exec(text);
              if (!match) continue;
              ctx.report.violation({
                message: `'${match[0].trim()}' is ${what} — take the value as an argument (HMOD-004 [pure-no-ambient-reads]).`,
                file,
                line: index + 1,
              });
            }
          });
        }
      },
    },
  },
} satisfies RuleSet;
