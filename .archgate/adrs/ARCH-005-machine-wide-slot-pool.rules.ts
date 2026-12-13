/// <reference path="../rules.d.ts" />

// decision: ARCH-005 §1
const SLOTS_SPECIFIER = /['"]@hancrafted\/slots['"]/;

const ALLOWED_IMPORTERS: readonly RegExp[] = [
  /^packages\/slots\//,
  /^packages\/cli\/src\/lib\/compose\.impure\.ts$/,
  /^packages\/cli\/src\/lib\/[^/]+\.test\.ts$/,
];

const SUFFIX = '(ARCH-005 [slot-seam])';

export default {
  rules: {
    'slot-seam': {
      description:
        'Only packages/cli/src/lib/compose.impure.ts and the test files of cli import @hancrafted/slots; every other file reaches the pool through the kernel SlotPool interface.',
      severity: 'error',
      async check(ctx) {
        const imports = await ctx.grepFiles(SLOTS_SPECIFIER, 'packages/**/*.ts');
        for (const { file, line } of imports) {
          if (ALLOWED_IMPORTERS.some((allowed) => allowed.test(file))) continue;
          ctx.report.violation({
            message: `'${file}' imports @hancrafted/slots. Take a SlotPool port instead; only cli/src/lib/compose.impure.ts wires the pool ${SUFFIX}.`,
            file,
            line,
          });
        }
      },
    },
  },
} satisfies RuleSet;
