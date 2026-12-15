/// <reference path="../rules.d.ts" />

const ADR = '.archgate/adrs/ARCH-008-update-ownership-policies-and-decision-table.md';
const UPDATE = 'packages/init/src/update';
const PART_TYPES = `${UPDATE}/part.types.ts`;
const DECIDE_TYPES = `${UPDATE}/decide.types.ts`;

const TAG = '(ARCH-008 [decide-vocabulary-matches-adr])';

const POLICY_TYPE = /export type Policy = ([^;]+);/;
const PROVENANCE_TYPE = /export type Provenance = ([^;]+);/;
const DECISION = /do: ((?:'[a-z]+'(?: \| )?)+)/g;
const REASON = /why: ((?:'[a-z]+'(?: \| )?)+)/g;
const QUOTED = /'([A-Za-z]+)'/g;
const TICKED = /`([^`]+)`/g;

const quoted = (text: string): string[] => [...text.matchAll(QUOTED)].map((match) => match[1]);

const sorted = (words: readonly string[]): string[] => [...new Set(words)].toSorted();

function adrList(adr: string, lead: string): string[] | undefined {
  const line = adr.split('\n').find((candidate) => candidate.includes(lead));
  if (line === undefined) return undefined;
  const tail = line.slice(line.indexOf('exactly:') + 'exactly:'.length).split('. ')[0];
  return [...tail.matchAll(TICKED)].map((match) => match[1]);
}

function typeList(pattern: RegExp): (source: string) => string[] | undefined {
  return (source) => {
    const found = pattern.exec(source)?.[1];
    return found === undefined ? undefined : quoted(found);
  };
}

function unionMembers(pattern: RegExp): (source: string) => string[] | undefined {
  return (source) => {
    const found = [...source.matchAll(pattern)].flatMap((match) => quoted(match[1]));
    return found.length === 0 ? undefined : found;
  };
}

interface Pairing {
  readonly name: string;
  readonly file: string;
  readonly lead: string;
  readonly code: (source: string) => string[] | undefined;
}

const pairings: readonly Pairing[] = [
  { name: 'policies', file: PART_TYPES, lead: 'The policies MUST be exactly', code: typeList(POLICY_TYPE) },
  { name: 'decisions', file: DECIDE_TYPES, lead: 'The decisions MUST be exactly', code: unionMembers(DECISION) },
  {
    name: 'conflict reasons',
    file: DECIDE_TYPES,
    lead: 'The conflict reasons MUST be exactly',
    code: unionMembers(REASON),
  },
  {
    name: 'provenances',
    file: DECIDE_TYPES,
    lead: 'The provenances MUST be exactly',
    code: typeList(PROVENANCE_TYPE),
  },
];

async function compare(ctx: RuleContext, adr: string, pairing: Pairing): Promise<void> {
  const source = await ctx.readFile(pairing.file).catch(() => undefined);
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

export default {
  rules: {
    'decide-vocabulary-matches-adr': {
      description:
        'The ownership policies, the decisions, the conflict reasons and the provenances of the update core are exactly the lists in ARCH-008 Decision 1.',
      severity: 'error',
      async check(ctx) {
        const adr = await ctx.readFile(ADR).catch(() => undefined);
        if (adr === undefined) {
          ctx.report.violation({ message: `${ADR} is missing ${TAG}.`, file: ADR });
          return;
        }
        for (const pairing of pairings) await compare(ctx, adr, pairing);
      },
    },
  },
} satisfies RuleSet;
