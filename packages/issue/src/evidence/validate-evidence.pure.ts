import { isRecord } from '../config/shape.pure.ts';
import { collapsed, unseenInCode, visibleText } from '../text/visible-text.pure.ts';
import type { TicketText } from '../ticket/ticket.types.ts';
import { filled, SHORTEST_QUOTE_CHARACTER_COUNT, unknownKeys } from '../triage/validate.pure.ts';
import { isPathInside, TICKET_SOURCE } from './cited-paths.pure.ts';
import type { CitedFiles, Evidence, EvidenceValidation } from './evidence.types.ts';

const AT = 'answer.evidence';

const MOST_LINES = 200;

const MOST_SCRIPT_CHARACTERS = 20_000;

interface Sources {
  readonly ticket: readonly string[];
  readonly files: CitedFiles;
}

type Problems = readonly string[];

type Part = (value: Readonly<Record<string, unknown>>, path: string, sources: Sources) => Problems;

const textProblems = (value: unknown, path: string): Problems =>
  filled(value) ? [] : [`${path}: must be a text that is not empty`];

function scriptProblems(script: unknown, path: string): Problems {
  if (!filled(script)) return textProblems(script, path);
  const lines = script.trimEnd().split('\n').length;
  const unseen = unseenInCode(script);
  return [
    ...(unseen === undefined ? [] : [`${path}: ${unseen}`]),
    ...(lines > MOST_LINES ? [`${path}: has ${lines} lines, and a script takes at most ${MOST_LINES}`] : []),
    ...(script.length > MOST_SCRIPT_CHARACTERS
      ? [`${path}: has ${script.length} characters, and a script takes at most ${MOST_SCRIPT_CHARACTERS}`]
      : []),
  ];
}

interface Cited {
  readonly path: string;
  readonly texts: Problems;
  readonly where: string;
}

function quoteProblems(quote: unknown, { path, texts, where }: Cited): Problems {
  if (!filled(quote)) return textProblems(quote, path);
  const wanted = collapsed(quote);
  if (!texts.some((text) => text.includes(wanted))) return [`${path}: is not in ${where}`];
  if (texts.includes(wanted) || Array.from(visibleText(quote)).length >= SHORTEST_QUOTE_CHARACTER_COUNT) return [];
  return [`${path}: must have at least ${SHORTEST_QUOTE_CHARACTER_COUNT} characters`];
}

const ticketQuote = (quote: unknown, path: string, { ticket }: Sources): Problems =>
  quoteProblems(quote, { path, texts: ticket, where: 'the title, the body or a comment of the ticket' });

interface FileCitation {
  readonly quote: unknown;
  readonly file: unknown;
  readonly path: string;
}

function fileQuote({ quote, file, path }: FileCitation, { files }: Sources): Problems {
  if (!isPathInside(file)) return [`${path}: must name a file inside the repository, not ${JSON.stringify(file)}`];
  const text = files.get(file);
  if (text === undefined) return [`${path}: the commit holds no file ${JSON.stringify(file)}`];
  const quotePath = path.replace(/\.(source|path)$/, '.quote');
  return quoteProblems(quote, { path: quotePath, texts: [collapsed(text)], where: `the file ${file}` });
}

const check: Part = (value, path) => {
  if (Object.hasOwn(value, 'none'))
    return [...unknownKeys(value, ['none'], path), ...textProblems(value.none, `${path}.none`)];
  return [
    ...unknownKeys(value, ['script', 'covers'], path),
    ...scriptProblems(value.script, `${path}.script`),
    ...textProblems(value.covers, `${path}.covers`),
  ];
};

const gone: Part = (value, path, sources) => [
  ...unknownKeys(value, ['quote', 'script'], path),
  ...ticketQuote(value.quote, `${path}.quote`, sources),
  ...scriptProblems(value.script, `${path}.script`),
];

const wanted: Part = (value, path, sources) => [
  ...unknownKeys(value, ['quote', 'source'], path),
  ...(value.source === TICKET_SOURCE
    ? ticketQuote(value.quote, `${path}.quote`, sources)
    : fileQuote({ quote: value.quote, file: value.source, path: `${path}.source` }, sources)),
];

const contradiction: Part = (value, path, sources) => [
  ...unknownKeys(value, ['path', 'quote', 'reason'], path),
  ...fileQuote({ quote: value.quote, file: value.path, path: `${path}.path` }, sources),
  ...textProblems(value.reason, `${path}.reason`),
];

const revert: Part = (value, path) => [
  ...unknownKeys(value, ['easy', 'reason'], path),
  ...(typeof value.easy === 'boolean' ? [] : [`${path}.easy: must be true or false`]),
  ...textProblems(value.reason, `${path}.reason`),
];

const PARTS: Readonly<Record<keyof Evidence, { readonly problems: Part; readonly required: boolean }>> = {
  check: { problems: check, required: true },
  gone: { problems: gone, required: false },
  wanted: { problems: wanted, required: false },
  contradiction: { problems: contradiction, required: false },
  revert: { problems: revert, required: true },
};

function partProblems(evidence: Readonly<Record<string, unknown>>, sources: Sources): Problems {
  return Object.entries(PARTS).flatMap(([name, { problems, required }]) => {
    const path = `${AT}.${name}`;
    if (!Object.hasOwn(evidence, name)) return required ? [`${path}: missing`] : [];
    const value = evidence[name];
    return isRecord(value) ? problems(value, path, sources) : [`${path}: must be an object`];
  });
}

export function validateEvidence(evidence: unknown, ticket: TicketText, files: CitedFiles): EvidenceValidation {
  if (evidence === undefined) return { kind: 'refused', problems: [`${AT}: missing`] };
  if (!isRecord(evidence)) return { kind: 'refused', problems: [`${AT}: must be an object`] };
  const texts = [ticket.title, ticket.body, ...ticket.comments.map((comment) => comment.text)].map(collapsed);
  const problems = [
    ...unknownKeys(evidence, Object.keys(PARTS), AT),
    ...partProblems(evidence, { ticket: texts, files }),
  ];
  return problems.length === 0
    ? { kind: 'accepted', evidence: evidence as unknown as Evidence }
    : { kind: 'refused', problems };
}
