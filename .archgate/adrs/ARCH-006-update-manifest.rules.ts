/// <reference path="../rules.d.ts" />

const ADR = '.archgate/adrs/ARCH-006-update-manifest.md';
const UPDATE = 'packages/init/src/update';
const MANIFEST_PARSER = `${UPDATE}/manifest.pure.ts`;
const MANIFEST_TYPES = `${UPDATE}/manifest.types.ts`;
const PART_TYPES = `${UPDATE}/part.types.ts`;

const TAG = '(ARCH-006 [manifest-schema-matches-adr])';

const TOP_FIELDS = /rejectUnknown\(raw, \[([^\]]*)\], ''\)/;
const PART_FIELDS = /rejectUnknown\(raw, \[([^\]]*)\], `\$\{key\}: `\)/;
const WRITTEN_POLICIES = /WRITTEN_POLICIES: readonly unknown\[\] = \[([^\]]*)\]/;
const PART_KEY = /const PART_KEY = \/\^\(\?:([A-Za-z|]+)\):/;
const LOCATOR_KIND = /kind: '([A-Za-z]+)'/g;
const SCHEMA_TYPE = /readonly schema: (\d+);/;
const QUOTED = /'([A-Za-z]+)'/g;
const TICKED = /`([^`]+)`/g;

const quoted = (text: string): string[] => [...text.matchAll(QUOTED)].map((match) => match[1]);

const sorted = (words: readonly string[]): string[] => [...new Set(words)].toSorted();

async function read(ctx: RuleContext, path: string): Promise<string | undefined> {
  return ctx.readFile(path).catch(() => undefined);
}

function adrList(adr: string, lead: string): string[] | undefined {
  const line = adr.split('\n').find((candidate) => candidate.includes(lead));
  if (line === undefined) return undefined;
  const tail = line.slice(line.indexOf('exactly:') + 'exactly:'.length).split('. ')[0];
  return [...tail.matchAll(TICKED)].map((match) => match[1]);
}

function sourceList(source: string, pattern: RegExp): string[] | undefined {
  const found = pattern.exec(source)?.[1];
  return found === undefined ? undefined : quoted(found);
}

interface Pairing {
  readonly name: string;
  readonly file: string;
  readonly lead: string;
  readonly code: (source: string) => string[] | undefined;
}

async function compare(ctx: RuleContext, adr: string, pairing: Pairing): Promise<void> {
  const source = await read(ctx, pairing.file);
  const documented = adrList(adr, pairing.lead);
  const coded = source === undefined ? undefined : pairing.code(source);
  if (documented === undefined || coded === undefined) {
    ctx.report.violation({
      message: `Cannot read the ${pairing.name}: '${pairing.file}' or the line "${pairing.lead}" in ${ADR} is missing ${TAG}.`,
      file: pairing.file,
    });
    return;
  }
  if (sorted(documented).join() === sorted(coded).join()) return;
  ctx.report.violation({
    message: `The ${pairing.name} in '${pairing.file}' are [${sorted(coded).join(', ')}] and ${ADR} lists [${sorted(documented).join(', ')}]. Change both in one commit ${TAG}.`,
    file: pairing.file,
  });
}

const KEY_KINDS = 'The part key kinds MUST be exactly';

const pairings: readonly Pairing[] = [
  {
    name: 'top-level manifest fields',
    file: MANIFEST_PARSER,
    lead: 'The top-level fields MUST be exactly',
    code: (source) => sourceList(source, TOP_FIELDS),
  },
  {
    name: 'part record fields',
    file: MANIFEST_PARSER,
    lead: "A part record's fields MUST be exactly",
    code: (source) => sourceList(source, PART_FIELDS),
  },
  {
    name: 'recorded policies',
    file: MANIFEST_PARSER,
    lead: 'The recorded policies MUST be exactly',
    code: (source) => {
      const written = sourceList(source, WRITTEN_POLICIES);
      return written === undefined ? undefined : [...written, 'kept'];
    },
  },
  {
    name: 'part key kinds the parser accepts',
    file: MANIFEST_PARSER,
    lead: KEY_KINDS,
    code: (source) => PART_KEY.exec(source)?.[1].split('|'),
  },
  {
    name: 'locator kinds',
    file: PART_TYPES,
    lead: KEY_KINDS,
    code: (source) => {
      const found = [...source.matchAll(LOCATOR_KIND)].map((match) => match[1]);
      return found.length === 0 ? undefined : found;
    },
  },
];

function schemaProblem(coded: string | undefined, documented: string | undefined): string | undefined {
  if (coded !== undefined && coded === documented) return undefined;
  return `The schema number in '${MANIFEST_TYPES}' is ${coded ?? 'unreadable'} and ${ADR} says ${documented ?? 'nothing'}. Raise the schema and the ADR together, with a migration and a frozen init for the old shape ${TAG}.`;
}

async function checkSchemaNumber(ctx: RuleContext, adr: string): Promise<void> {
  const types = await read(ctx, MANIFEST_TYPES);
  const coded = types === undefined ? undefined : SCHEMA_TYPE.exec(types)?.[1];
  const message = schemaProblem(coded, /The schema number is `(\d+)`/.exec(adr)?.[1]);
  if (message !== undefined) ctx.report.violation({ message, file: MANIFEST_TYPES });
}

export default {
  rules: {
    'manifest-schema-matches-adr': {
      description:
        'The schema number, the top-level fields, the part record fields, the recorded policies and the part key kinds of the manifest parser and the Locator type are exactly the lists in ARCH-006 Decision 1.',
      severity: 'error',
      async check(ctx) {
        const adr = await read(ctx, ADR);
        if (adr === undefined) {
          ctx.report.violation({ message: `${ADR} is missing ${TAG}.`, file: ADR });
          return;
        }
        await checkSchemaNumber(ctx, adr);
        for (const pairing of pairings) await compare(ctx, adr, pairing);
      },
    },
  },
} satisfies RuleSet;
