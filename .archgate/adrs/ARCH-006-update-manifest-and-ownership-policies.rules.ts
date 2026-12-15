/// <reference path="../rules.d.ts" />

const ADR = '.archgate/adrs/ARCH-006-update-manifest-and-ownership-policies.md';
const UPDATE = 'packages/init/src/update';
const MANIFEST_PARSER = `${UPDATE}/manifest.pure.ts`;
const MANIFEST_TYPES = `${UPDATE}/manifest.types.ts`;
const PART_TYPES = `${UPDATE}/part.types.ts`;
const DECIDE_TYPES = `${UPDATE}/decide.types.ts`;
const COMPAT_TEST = `${UPDATE}/manifest-compat.test.ts`;

const SCHEMA_TAG = '(ARCH-006 [manifest-schema-matches-adr])';
const DECIDE_TAG = '(ARCH-006 [decide-vocabulary-matches-adr])';
const COMPAT_TAG = '(ARCH-006 [manifest-compat-fixtures])';

const TOP_FIELDS = /rejectUnknown\(raw, \[([^\]]*)\], ''\)/;
const PART_FIELDS = /rejectUnknown\(raw, \[([^\]]*)\], `\$\{key\}: `\)/;
const WRITTEN_POLICIES = /WRITTEN_POLICIES: readonly unknown\[\] = \[([^\]]*)\]/;
const SCHEMA_TYPE = /readonly schema: (\d+);/;
const POLICY_TYPE = /export type Policy = ([^;]+);/;
const DECISION_TYPE = /do: ((?:'[a-z]+'(?: \| )?)+)/g;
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
  readonly tag: string;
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
      message: `Cannot read the ${pairing.name}: '${pairing.file}' or the line "${pairing.lead}" in ${ADR} is missing ${pairing.tag}.`,
      file: pairing.file,
    });
    return;
  }
  if (sorted(documented).join() === sorted(coded).join()) return;
  ctx.report.violation({
    message: `The ${pairing.name} in '${pairing.file}' are [${sorted(coded).join(', ')}] and ${ADR} lists [${sorted(documented).join(', ')}]. Change both in one commit ${pairing.tag}.`,
    file: pairing.file,
  });
}

const manifestPairings: readonly Pairing[] = [
  {
    name: 'top-level manifest fields',
    tag: SCHEMA_TAG,
    file: MANIFEST_PARSER,
    lead: 'The top-level fields MUST be exactly',
    code: (source) => sourceList(source, TOP_FIELDS),
  },
  {
    name: 'part record fields',
    tag: SCHEMA_TAG,
    file: MANIFEST_PARSER,
    lead: "A part record's fields MUST be exactly",
    code: (source) => sourceList(source, PART_FIELDS),
  },
  {
    name: 'recorded policies',
    tag: SCHEMA_TAG,
    file: MANIFEST_PARSER,
    lead: 'The recorded policies MUST be exactly',
    code: (source) => {
      const written = sourceList(source, WRITTEN_POLICIES);
      return written === undefined ? undefined : [...written, 'kept'];
    },
  },
];

const decideVocabulary: readonly Pairing[] = [
  {
    name: 'ownership policies',
    tag: DECIDE_TAG,
    file: PART_TYPES,
    lead: 'The policies MUST be exactly',
    code: (source) => {
      const found = POLICY_TYPE.exec(source)?.[1];
      return found === undefined ? undefined : quoted(found);
    },
  },
  {
    name: 'decisions',
    tag: DECIDE_TAG,
    file: DECIDE_TYPES,
    lead: 'The decisions MUST be exactly',
    code: (source) => {
      const found = [...source.matchAll(DECISION_TYPE)].flatMap((match) => quoted(match[1]));
      return found.length === 0 ? undefined : found;
    },
  },
];

function schemaProblem(coded: string | undefined, documented: string | undefined): string | undefined {
  if (coded !== undefined && coded === documented) return undefined;
  return `The schema number in '${MANIFEST_TYPES}' is ${coded ?? 'unreadable'} and ${ADR} says ${documented ?? 'nothing'}. Raise the schema and the ADR together, with a migration and a fixture for the old shape ${SCHEMA_TAG}.`;
}

async function checkSchemaNumber(ctx: RuleContext, adr: string): Promise<void> {
  const types = await read(ctx, MANIFEST_TYPES);
  const coded = types === undefined ? undefined : SCHEMA_TYPE.exec(types)?.[1];
  const message = schemaProblem(coded, /The schema number is `(\d+)`/.exec(adr)?.[1]);
  if (message !== undefined) ctx.report.violation({ message, file: MANIFEST_TYPES });
}

async function readAdr(ctx: RuleContext, tag: string): Promise<string | undefined> {
  const adr = await read(ctx, ADR);
  if (adr === undefined) ctx.report.violation({ message: `${ADR} is missing ${tag}.`, file: ADR });
  return adr;
}

export default {
  rules: {
    'manifest-schema-matches-adr': {
      description:
        'The schema number, the top-level fields, the part record fields and the recorded policies of the manifest parser are exactly the lists in ARCH-006 Decision 1.',
      severity: 'error',
      async check(ctx) {
        const adr = await readAdr(ctx, SCHEMA_TAG);
        if (adr === undefined) return;
        await checkSchemaNumber(ctx, adr);
        for (const pairing of manifestPairings) await compare(ctx, adr, pairing);
      },
    },
    'decide-vocabulary-matches-adr': {
      description:
        'The ownership policies and the decisions of the update core are exactly the lists in ARCH-006 Decision 2.',
      severity: 'error',
      async check(ctx) {
        const adr = await readAdr(ctx, DECIDE_TAG);
        if (adr === undefined) return;
        for (const pairing of decideVocabulary) await compare(ctx, adr, pairing);
      },
    },
    'manifest-compat-fixtures': {
      description:
        'The manifest compatibility test exists and holds a fixture for the schema number the parser reads, so a schema change cannot land without the old shape.',
      severity: 'error',
      async check(ctx) {
        const types = await read(ctx, MANIFEST_TYPES);
        const schema = types === undefined ? undefined : SCHEMA_TYPE.exec(types)?.[1];
        const test = await read(ctx, COMPAT_TEST);
        if (test !== undefined && schema !== undefined && test.includes(`schema: ${schema}`)) return;
        ctx.report.violation({
          message: `'${COMPAT_TEST}' is missing or holds no fixture with schema ${schema ?? '(unreadable)'}. Every manifest shape a release wrote MUST keep parsing ${COMPAT_TAG}.`,
          file: COMPAT_TEST,
        });
      },
    },
  },
} satisfies RuleSet;
