/// <reference path="../rules.d.ts" />

// decision: HCODE-005 §2
const ADR_ID = 'HCODE-005';
const ABBREVIATIONS = ['Ms', 'Sec', 'Secs', 'Min', 'Mins', 'Px', 'Pct', 'Deg', 'Hz', 'Fps'];
const FULL_WORDS: Record<string, string> = {
  ms: 'Milliseconds',
  sec: 'Seconds',
  secs: 'Seconds',
  min: 'Minutes or Minimum',
  mins: 'Minutes',
  px: 'Pixels',
  pct: 'Percent',
  deg: 'Degrees',
  hz: 'Hertz',
  fps: 'FramesPerSecond',
};
const DECLARATION_RE =
  /\b(?:const|let|var|function|class|interface|type|enum)\s+([A-Za-z_$][\w$]*)|\b([A-Za-z_$][\w$]*)\s*[?]?\s*:\s*(?:number|bigint)\b/g;
const CAMEL_SUFFIX_RE = new RegExp(`[a-z0-9](${ABBREVIATIONS.join('|')})$`);
const SNAKE_SUFFIX_RE = new RegExp(`_(${ABBREVIATIONS.join('|')})$`, 'i');
const COMMENT_LINE_RE = /^\s*(?:\/\/|\/\*|\*)/;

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

function abbreviatedUnit(name: string): string | null {
  const match = CAMEL_SUFFIX_RE.exec(name) ?? SNAKE_SUFFIX_RE.exec(name);
  return match ? match[1] : null;
}

export default {
  rules: {
    'unit-suffix-in-full': {
      description:
        'A declared identifier never ends in an abbreviated unit (Ms, Sec, Min, Px, Pct, Deg, Hz, Fps) in any casing: the unit is a suffix spelled in full.',
      severity: 'error',
      async check(ctx) {
        const values = await projectValues(ctx);
        for (const file of await governedFiles(ctx, values)) {
          const lines = (await ctx.readFile(file)).split('\n');
          lines.forEach((text, index) => {
            if (COMMENT_LINE_RE.test(text)) return;
            for (const match of text.matchAll(DECLARATION_RE)) {
              const name = match[1] ?? match[2];
              const unit = abbreviatedUnit(name);
              if (!unit) continue;
              ctx.report.violation({
                message: `'${name}' abbreviates its unit '${unit}' — spell it in full (${FULL_WORDS[unit.toLowerCase()]}) (HCODE-005 [unit-suffix-in-full]).`,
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
