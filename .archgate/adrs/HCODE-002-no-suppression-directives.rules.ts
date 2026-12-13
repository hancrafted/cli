/// <reference path="../rules.d.ts" />

// decision: HCODE-002 §1
const ADR_ID = 'HCODE-002';
const DIRECTIVE_RE =
  /(?:\/\/|\/\*|<!--)[ \t*]*((?:eslint|oxlint)-(?:disable|enable)(?:-next-line|-line)?|fallow-(?:ignore-next-line|ignore-file|ignore-start|ignore-end|override-threshold-next-line))\b/;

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
    'no-suppression-directives': {
      description:
        'No governed file carries an inline suppression directive of eslint, oxlint or fallow, in any comment form. A rule that is wrong for a class of files is turned off in the tool config behind a glob, with its reason.',
      severity: 'error',
      async check(ctx) {
        const values = await projectValues(ctx);
        for (const file of await governedFiles(ctx, values)) {
          const lines = (await ctx.readFile(file)).split('\n');
          lines.forEach((text, index) => {
            const match = DIRECTIVE_RE.exec(text);
            if (!match) return;
            ctx.report.violation({
              message: `Inline suppression '${match[1]}' — delete it and fix the code, or turn the rule off in the tool config behind a glob with its reason (HCODE-002 [no-suppression-directives]).`,
              file,
              line: index + 1,
            });
          });
        }
      },
    },
  },
} satisfies RuleSet;
