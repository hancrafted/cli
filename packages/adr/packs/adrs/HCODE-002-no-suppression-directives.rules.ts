/// <reference path="../rules.d.ts" />

// decision: HCODE-002 §1
const DIRECTIVE_RE =
  /(?:\/\/|\/\*|<!--)[ \t*]*((?:eslint|oxlint)-(?:disable|enable)(?:-next-line|-line)?|fallow-(?:ignore-next-line|ignore-file|ignore-start|ignore-end|override-threshold-next-line))\b/;

const CODE_FILES = '**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}';
const GENERATED_RE = /\.generated\./;

export default {
  rules: {
    'no-suppression-directives': {
      description:
        'No code file that git tracks, except a generated one, carries an inline suppression directive of eslint, oxlint or fallow, in any comment form. A rule that is wrong for a class of files is turned off in the tool config behind a glob, with its reason.',
      severity: 'error',
      async check(ctx) {
        const files = (await ctx.glob(CODE_FILES)).filter((path) => !GENERATED_RE.test(path)).sort();
        for (const file of files) {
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
