/// <reference path="../rules.d.ts" />

// decision: HCODE-003 §1
const CSS_FILES = '**/*.css';
const OUT_OF_SCOPE_RE = /\.generated\.|(?:^|\/)(?:acceptance|evals|fixtures)\//;
const QUOTED_OR_COMMENT_RE = /"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'|\/\*[\s\S]*?(?:\*\/|$)/g;
const POINTER_RE = /^\/\*\s*(?:decision|spec|evidence|debt):/;

const lineOf = (text: string, offset: number): number => text.slice(0, offset).split('\n').length;

function commentLines(css: string): number[] {
  return [...css.matchAll(QUOTED_OR_COMMENT_RE)]
    .filter(({ 0: token }) => token.startsWith('/*') && !POINTER_RE.test(token))
    .map(({ index }) => lineOf(css, index));
}

export default {
  rules: {
    'no-css-comments': {
      description:
        'No CSS file that git tracks, except a generated one and test data, carries a comment other than a pointer marker. oxlint does not read CSS, so this rule stands beside the rule no-comments of the plugin for oxlint.',
      severity: 'error',
      async check(ctx) {
        const files = (await ctx.glob(CSS_FILES)).filter((path) => !OUT_OF_SCOPE_RE.test(path)).sort();
        for (const file of files) {
          for (const line of commentLines(await ctx.readFile(file))) {
            ctx.report.violation({
              message:
                'CSS comment: turn the value into a named token, or replace the comment with a `/* decision: … */` pointer marker. Ladder: HCODE-003 §2 (HCODE-003 [no-css-comments]).',
              file,
              line,
            });
          }
        }
      },
    },
  },
} satisfies RuleSet;
