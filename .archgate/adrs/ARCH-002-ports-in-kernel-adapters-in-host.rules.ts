/// <reference path="../rules.d.ts" />

// decision: ARCH-002 §1
const KERNEL_FILES = 'packages/kernel/src/**/*';
const KERNEL_FILE_RE = /^packages\/kernel\/src\/(?:index\.ts|(?:[^/]+\/)*[^/]+\.types\.ts)$/;

const SUFFIX = '(ARCH-002 [kernel-types-only])';

export default {
  rules: {
    'kernel-types-only': {
      description:
        'Every file of packages/kernel/src is a .types.ts file or index.ts, and holds no runtime statement: erasing its types leaves an empty program.',
      severity: 'error',
      async check(ctx) {
        for (const file of (await ctx.glob(KERNEL_FILES)).sort()) {
          if (!KERNEL_FILE_RE.test(file)) {
            ctx.report.violation({
              message: `'${file}' is not a .types.ts file or index.ts. kernel holds types only: move the code to host or to the domain that uses it ${SUFFIX}.`,
              file,
            });
            continue;
          }
          const { body } = await ctx.ast(file, 'typescript');
          if (body.length === 0) continue;
          ctx.report.violation({
            message: `'${file}' holds runtime code (${body.map((node) => node.type).join(', ')}) once its types are erased. kernel holds types only ${SUFFIX}.`,
            file,
          });
        }
      },
    },
  },
} satisfies RuleSet;
