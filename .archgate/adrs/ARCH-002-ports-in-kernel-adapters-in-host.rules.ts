/// <reference path="../rules.d.ts" />

// decision: ARCH-002 §1
const KERNEL_FILES = 'packages/kernel/src/**/*';
const KERNEL_FILE_RE = /^packages\/kernel\/src\/(?:index\.ts|(?:[^/]+\/)*[^/]+\.types\.ts)$/;

const SUFFIX = '(ARCH-002 [kernel-types-only])';

// decision: ARCH-002 §3
const TYPE_FILES = 'packages/kernel/src/**/*.types.ts';
const PACKAGE_FILES = 'packages/*/{src,evals}/**/*.ts';
const DECLARATION_START_RE = /^(?=export )/m;
const INTERFACE_RE = /^export (?:interface (\w+)|type (\w+)(?:<[^;{]*>)?\s*=\s*(?:Readonly<\s*)?\{)/;
const KERNEL_IMPORT_RE = /import\s+(?:type\s+)?\{([^}]*)\}\s+from\s+'@hancrafted\/kernel'/g;
const TEST_FILE_RE = /\.test\.ts$/;
const IMPLEMENTING_PACKAGE = 'host';

async function usersOfKernel(ctx: RuleContext): Promise<Map<string, Set<string>>> {
  const users = new Map<string, Set<string>>();
  for (const file of await ctx.glob(PACKAGE_FILES)) {
    if (TEST_FILE_RE.test(file)) continue;
    const [, owner] = file.split('/');
    for (const [, names] of (await ctx.readFile(file)).matchAll(KERNEL_IMPORT_RE)) {
      for (const name of names.match(/\w+/g) ?? []) users.set(name, (users.get(name) ?? new Set()).add(owner));
    }
  }
  return users;
}

interface KernelInterface {
  name: string;
  file: string;
  isPartOfAnother: boolean;
}

async function kernelInterfaces(ctx: RuleContext): Promise<KernelInterface[]> {
  const files = (await ctx.glob(TYPE_FILES)).sort();
  const sources = await Promise.all(files.map(async (file) => ({ file, source: await ctx.readFile(file) })));
  const declarations = sources.flatMap(({ file, source }) =>
    source.split(DECLARATION_START_RE).map((text) => ({ file, text, words: new Set(text.match(/\w+/g)) })),
  );
  return declarations.flatMap((declaration) => {
    const match = INTERFACE_RE.exec(declaration.text);
    if (match === null) return [];
    const name = match[1] ?? match[2];
    const others = declarations.filter((other) => other !== declaration);
    return [{ name, file: declaration.file, isPartOfAnother: others.some(({ words }) => words.has(name)) }];
  });
}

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
    'kernel-interface-users': {
      description:
        'An exported interface or object type of kernel is implemented in host, is part of another kernel type, or is imported by at least two packages.',
      severity: 'error',
      async check(ctx) {
        const interfaces = await kernelInterfaces(ctx);
        const users = await usersOfKernel(ctx);
        for (const { name, file, isPartOfAnother } of interfaces) {
          const packages = [...(users.get(name) ?? [])];
          if (isPartOfAnother || packages.length > 1 || packages.includes(IMPLEMENTING_PACKAGE)) continue;
          ctx.report.violation({
            message: `'${name}' is in kernel, but it has ${packages.length === 0 ? 'no user' : `one user, '${packages[0]}'`}. Keep it in its package until a second one needs it (ARCH-002 [kernel-interface-users]).`,
            file,
          });
        }
      },
    },
  },
} satisfies RuleSet;
