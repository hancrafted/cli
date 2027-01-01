/// <reference path="../rules.d.ts" />

// decision: ARCH-004 §3
const SELF_RELATIVE = /\bimport\.meta\.(?:url|dirname|filename)\b/;

const EXEMPT: readonly RegExp[] = [/^packages\/host\//, /^packages\/adr\/packs\//, /\.test\.ts$/];

const SUFFIX = '(ARCH-004 [no-self-relative-reads])';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function sourceGlobs(ctx: RuleContext): Promise<string[] | undefined> {
  const root: unknown = await ctx.readJSON('package.json').catch(() => undefined);
  if (!isRecord(root)) return undefined;
  const listed = Array.isArray(root.workspaces) ? root.workspaces : [];
  const workspaces = listed.filter((entry): entry is string => typeof entry === 'string');
  return [...workspaces.map((entry) => `${entry}/**/*.ts`), 'tooling/**/*.ts', 'scripts/**/*.ts'];
}

export default {
  rules: {
    'no-self-relative-reads': {
      description:
        'No file of a workspace package, of tooling/ or of scripts/ reads import.meta.url, import.meta.dirname or import.meta.filename, except packages/host and test files: a self-relative read finds the source tree, which the compiled binary does not have.',
      severity: 'error',
      async check(ctx) {
        const globs = await sourceGlobs(ctx);
        if (globs === undefined) {
          ctx.report.violation({
            message: `'package.json' is missing or is not a JSON object ${SUFFIX}.`,
            file: 'package.json',
          });
          return;
        }
        const hits = (await Promise.all(globs.map((glob) => ctx.grepFiles(SELF_RELATIVE, glob)))).flat();
        for (const { file, line, content } of hits) {
          if (EXEMPT.some((exempt) => exempt.test(file))) continue;
          const read = SELF_RELATIVE.exec(content)?.[0] ?? 'import.meta';
          ctx.report.violation({
            message: `'${file}' reads ${read}. The compiled binary has no source tree: take the file from the Assets port, or the checkout from sourceTreeRoot() in host ${SUFFIX}.`,
            file,
            line,
          });
        }
      },
    },
  },
} satisfies RuleSet;
