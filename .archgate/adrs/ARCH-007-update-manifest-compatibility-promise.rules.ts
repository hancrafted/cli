/// <reference path="../rules.d.ts" />

const SHAPES = 'packages/init/src/update/manifest-shape.pure.ts';
const FROZEN = 'packages/init/fixtures/inits/*.json';
const MANIFEST = '.hancrafted/manifest.json';

const TAG = '(ARCH-007 [manifest-shape-pinned])';

const PINNED_VERSION = /version: '([^']+)'/g;

interface Frozen {
  readonly writer: string | undefined;
  readonly commented: boolean;
}

async function frozenInit(ctx: RuleContext, path: string): Promise<Frozen> {
  const tree = (await ctx.readJSON(path).catch(() => ({}))) as { files?: Record<string, string> };
  try {
    const manifest = JSON.parse(tree.files?.[MANIFEST] ?? '') as {
      writer?: string;
      parts?: Record<string, { comment?: string }>;
    };
    const commented = Object.values(manifest.parts ?? {}).some((recorded) => recorded.comment !== undefined);
    return { writer: manifest.writer, commented };
  } catch {
    return { writer: undefined, commented: false };
  }
}

export default {
  rules: {
    'manifest-shape-pinned': {
      description:
        'Every version MANIFEST_SHAPES pins has a frozen init whose manifest that version wrote, and a frozen init of the first manifest shape, with no block comment style, exists.',
      severity: 'error',
      async check(ctx) {
        const shapes = await ctx.readFile(SHAPES).catch(() => undefined);
        const pinned = shapes === undefined ? [] : [...shapes.matchAll(PINNED_VERSION)].map((match) => match[1]);
        if (pinned.length === 0) {
          ctx.report.violation({ message: `'${SHAPES}' pins no manifest shape ${TAG}.`, file: SHAPES });
          return;
        }
        const frozen = await Promise.all((await ctx.glob(FROZEN)).map((path) => frozenInit(ctx, path)));
        for (const version of pinned.filter((wanted) => !frozen.some(({ writer }) => writer === wanted))) {
          ctx.report.violation({
            message: `No frozen init in ${FROZEN} holds a manifest written by ${version}, which MANIFEST_SHAPES pins. Freeze one with node scripts/freeze-init-fixture.ts ${TAG}.`,
            file: SHAPES,
          });
        }
        if (!frozen.some(({ writer, commented }) => writer !== undefined && !commented)) {
          ctx.report.violation({
            message: `No frozen init in ${FROZEN} holds the first manifest shape, whose blocks carry no comment style ${TAG}.`,
            file: SHAPES,
          });
        }
      },
    },
  },
} satisfies RuleSet;
