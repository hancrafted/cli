/// <reference path="../rules.d.ts" />

// decision: ARCH-015 §2
const MANIFEST = 'packages/adr/packs/packs.json';
const ADR_FILES = '.archgate/adrs/*.md';
const REPOSITORY_ADRS_IN_A_PACK_DOMAIN = new Set(['HCODE-006']);
const ID_RE = /\/(([A-Z]+)-\d{3})-[^/]+\.md$/;
const ENTRY_RE = /^([A-Z]+)-\d{3}/;
const RETIRED_HISTORY = new Set(['GEN-001-adr', 'GEN-002-adr-symlink-claude-rules']);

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

function foreignEntries({ domains, packs, history }: Manifest): string[] {
  const prefixes = new Set(Object.values(domains));
  const current = history.filter((entry) => !RETIRED_HISTORY.has(entry));
  return [...packs.flatMap(({ adrs }) => adrs), ...current].filter((entry) => {
    const [id = entry, prefix = ''] = ENTRY_RE.exec(entry) ?? [];
    return !prefixes.has(prefix) || REPOSITORY_ADRS_IN_A_PACK_DOMAIN.has(id);
  });
}

export default {
  rules: {
    'pack-domains': {
      description:
        'An ADR in the domain of a pack is listed by a pack, and packs.json names no ADR outside those domains.',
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
        for (const entry of foreignEntries(manifest))
          ctx.report.violation({
            message: `${MANIFEST} names '${entry}', which no pack may ship. An entry of this repository in the history makes adr sync delete that file in other projects ${SUFFIX}.`,
            file: MANIFEST,
          });
      },
    },
  },
} satisfies RuleSet;
