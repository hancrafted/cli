/// <reference path="../rules.d.ts" />

// decision: ARCH-015 §2
const MANIFEST = 'packages/adr/packs/packs.json';
const ADR_FILES = '.archgate/adrs/*.md';
const REPOSITORY_ADRS_IN_A_PACK_DOMAIN = new Set(['HCODE-006']);
const ID_RE = /\/(([A-Z]+)-\d{3})-[^/]+\.md$/;
const HISTORY_ID_RE = /^[A-Z]+-\d{3}/;

const SUFFIX = '(ARCH-015 [pack-domains])';

interface Manifest {
  domains: Record<string, string>;
  packs: { id: string; adrs: string[] }[];
  history: string[];
}

interface Adr {
  id: string;
  prefix: string;
  file: string;
}

async function adrsOf(ctx: RuleContext): Promise<Adr[]> {
  return (await ctx.glob(ADR_FILES)).sort().flatMap((file) => {
    const match = ID_RE.exec(file);
    return match === null ? [] : [{ id: match[1], prefix: match[2], file }];
  });
}

const borrowsPackDomain = ({ id, prefix }: Adr, { domains }: Manifest): boolean =>
  Object.values(domains).includes(prefix) && !REPOSITORY_ADRS_IN_A_PACK_DOMAIN.has(id);

const isInHistory = ({ id }: Adr, { history }: Manifest): boolean =>
  history.some((stem) => HISTORY_ID_RE.exec(stem)?.[0] === id);

export default {
  rules: {
    'pack-domains': {
      description:
        'An ADR in the domain of a pack is listed by a pack, and an ADR that no pack lists is not in the history of packs.json.',
      severity: 'error',
      async check(ctx) {
        const manifest = (await ctx.readJSON(MANIFEST)) as Manifest;
        const shipped = new Set(manifest.packs.flatMap(({ adrs }) => adrs));
        const own = (await adrsOf(ctx)).filter(({ id }) => !shipped.has(id));
        for (const { id, file } of own.filter((adr) => borrowsPackDomain(adr, manifest)))
          ctx.report.violation({
            message: `'${id}' uses the domain of a pack, but no pack lists it. Give it a domain of this repository, or add it to its pack ${SUFFIX}.`,
            file,
          });
        for (const { id } of own.filter((adr) => isInHistory(adr, manifest)))
          ctx.report.violation({
            message: `'${id}' belongs to this repository, but the history of ${MANIFEST} names it, so adr sync would delete it elsewhere ${SUFFIX}.`,
            file: MANIFEST,
          });
      },
    },
  },
} satisfies RuleSet;
