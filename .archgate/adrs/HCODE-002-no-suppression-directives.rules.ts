/// <reference path="../rules.d.ts" />

// decision: HCODE-002 §1
const DIRECTIVE_RE =
  /(?:\/\*[\s\u0085*]*|(?:\/\/|<!--)(?:[^\S\r\n]|[\u0085*])*)((?:eslint|oxlint)-(?:disable|enable)(?:-next-line|-line)?|fallow-(?:ignore-next-line|ignore-file|ignore-start|ignore-end|override-threshold-next-line))\b/g;

const CODE_FILES = '**/*.{ts,tsx,mts,cts,js,jsx,mjs,cjs}';
const GENERATED_RE = /\.generated\./;

const lineOf = (text: string, offset: number): number => text.slice(0, offset).split('\n').length;

export default {
  rules: {
    'no-suppression-directives': {
      description:
        'No code file that git tracks, except a generated one, carries an inline suppression directive of eslint, oxlint or fallow, in any comment form. A rule that is wrong for a class of files is turned off in the tool config behind a glob, with its reason.',
      severity: 'error',
      async check(ctx) {
        const files = (await ctx.glob(CODE_FILES)).filter((path) => !GENERATED_RE.test(path)).sort();
        for (const file of files) {
          const text = await ctx.readFile(file);
          for (const match of text.matchAll(DIRECTIVE_RE)) {
            ctx.report.violation({
              message: `Inline suppression '${match[1]}' — delete it and fix the code, or turn the rule off in the tool config behind a glob with its reason (HCODE-002 [no-suppression-directives]).`,
              file,
              line: lineOf(text, match.index + match[0].length - match[1].length),
            });
          }
        }
      },
    },
  },
} satisfies RuleSet;
