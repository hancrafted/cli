/// <reference path="../rules.d.ts" />

// decision: ARCH-005 §1
const SLOTS_SPECIFIER = /['"]@hancrafted\/slots['"]/;

const ALLOWED_IMPORTERS: readonly RegExp[] = [
  /^packages\/slots\//,
  /^packages\/cli\/src\/lib\/compose\.impure\.ts$/,
  /^packages\/cli\/src\/lib\/[^/]+\.test\.ts$/,
];

const SLOTS_INDEX = 'packages/slots/src/index.ts';
const ALLOWED_EXPORT =
  /^export (type\b|\{ (slotPool|createSlotCommand|slotSettings|SLOTS_SECTION, USER_SLOTS_SECTION) \} from )/;

const SUFFIX = '(ARCH-005 [slot-seam])';

export default {
  rules: {
    'slot-seam': {
      description:
        'Only packages/cli/src/lib/compose.impure.ts and the test files of cli import @hancrafted/slots, and it exports only slotPool, createSlotCommand, slotSettings, its two config sections and types; every other file reaches the pool through the kernel SlotPool interface.',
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
        const exported = await ctx.grepFiles(/^export\b/, SLOTS_INDEX);
        for (const { file, line, content } of exported) {
          if (ALLOWED_EXPORT.test(content)) continue;
          ctx.report.violation({
            message: `'${file}' exports more than slotPool, createSlotCommand, slotSettings and its two config sections. Keep the package deletable: add no other export ${SUFFIX}.`,
            file,
            line,
          });
        }
      },
    },
  },
} satisfies RuleSet;
