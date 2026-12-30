import type { FieldConfig, TriageConfig } from '../config/config.types.ts';
import { isRecord } from '../config/shape.pure.ts';
import { collapsed, visibleText } from '../text/visible-text.pure.ts';
import type { TicketText } from '../ticket/ticket.types.ts';
import type { Choice, Proposal, Validation } from './proposal.types.ts';

const NONE = 'none';

const CHOICE_KEYS: readonly string[] = ['value', 'reason', 'quote'];

export const SHORTEST_QUOTE_CHARACTER_COUNT = 8;

const ANSWER_SHAPE = 'answer: must be an object with the key "fields"';

interface Named {
  readonly path: string;
  readonly field: FieldConfig;
  readonly sources: readonly string[];
}

export const filled = (value: unknown): value is string => typeof value === 'string' && visibleText(value) !== '';

export const unknownKeys = (value: object, known: readonly string[], path: string): readonly string[] =>
  Object.keys(value)
    .filter((key) => !known.includes(key))
    .map((key) => `${path}: unknown key ${JSON.stringify(key)}`);

const isAllowed = (field: FieldConfig, value: unknown): boolean =>
  typeof value === 'string' &&
  (Object.hasOwn(field.values, value) || (value === NONE && field.choose === 'some-or-none'));

function quoteProblems(quote: unknown, { path, sources }: Named): readonly string[] {
  if (!filled(quote)) return [`${path}.quote: must be a text that is not empty`];
  const wanted = collapsed(quote);
  if (!sources.some((source) => source.includes(wanted))) {
    return [`${path}.quote: is not in the title, the body or a comment of the ticket`];
  }
  if (sources.includes(wanted) || Array.from(visibleText(quote)).length >= SHORTEST_QUOTE_CHARACTER_COUNT) return [];
  return [
    `${path}.quote: must have at least ${SHORTEST_QUOTE_CHARACTER_COUNT} characters, or be the whole title, body or comment`,
  ];
}

function choiceProblems(choice: unknown, named: Named): readonly string[] {
  const { path, field } = named;
  if (!isRecord(choice)) return [`${path}: must be an object with value, reason and quote`];
  const value = isAllowed(field, choice.value)
    ? []
    : [`${path}.value: the field has no value ${JSON.stringify(choice.value)}`];
  const reason = filled(choice.reason) ? [] : [`${path}.reason: must be a text that is not empty`];
  return [...unknownKeys(choice, CHOICE_KEYS, path), ...value, ...reason, ...quoteProblems(choice.quote, named)];
}

const COUNT_PROBLEMS: Readonly<Record<FieldConfig['choose'], (count: number) => string | undefined>> = {
  one: (count) => (count === 1 ? undefined : `takes exactly one choice, not ${count}`),
  'some-or-none': (count) => (count > 0 ? undefined : 'takes at least one choice, or "none"'),
  'where-it-applies': () => undefined,
};

function setProblems(values: readonly unknown[], { path, field }: Named): readonly string[] {
  const count = COUNT_PROBLEMS[field.choose](values.length);
  const alone = values.includes(NONE) && values.some((value) => value !== NONE);
  const repeated = values.filter((value, index) => values.indexOf(value) !== index);
  return [
    ...(count === undefined ? [] : [`${path}: ${count}`]),
    ...(alone && field.choose === 'some-or-none' ? [`${path}: "none" must be the only choice`] : []),
    ...[...new Set(repeated)].map((value) => `${path}: ${JSON.stringify(value)} is chosen twice`),
  ];
}

function fieldProblems(choices: unknown, named: Named): readonly string[] {
  if (choices === undefined) return [`${named.path}: missing`];
  if (!Array.isArray(choices)) return [`${named.path}: must be a list of choices`];
  if (choices.length > Object.keys(named.field.values).length + 1) {
    return [`${named.path}: ${choices.length} choices are more than the field has values`];
  }
  const values = choices.map((choice) => (isRecord(choice) ? choice.value : choice));
  const each = choices.flatMap((choice, index) =>
    choiceProblems(choice, { ...named, path: `${named.path}[${index}]` }),
  );
  return [...setProblems(values, named), ...each];
}

function answeredProblems(
  answered: Readonly<Record<string, unknown>>,
  config: TriageConfig,
  ticket: TicketText,
): readonly string[] {
  const sources = [ticket.title, ticket.body, ...ticket.comments.map((comment) => comment.text)].map(collapsed);
  const unknown = Object.keys(answered)
    .filter((name) => !Object.hasOwn(config.fields, name))
    .map((name) => `fields.${name}: the config has no field ${JSON.stringify(name)}`);
  const known = Object.entries(config.fields).flatMap(([name, field]) =>
    fieldProblems(Object.hasOwn(answered, name) ? answered[name] : undefined, {
      path: `fields.${name}`,
      field,
      sources,
    }),
  );
  return [...unknown, ...known];
}

function proposalOf(answered: Readonly<Record<string, unknown>>, config: TriageConfig): Proposal {
  const fields = Object.keys(config.fields).map((name) => [name, answered[name] as readonly Choice[]] as const);
  return { fields: Object.fromEntries(fields) };
}

export function validateProposal(answer: unknown, config: TriageConfig, ticket: TicketText): Validation {
  if (!isRecord(answer)) return { kind: 'refused', problems: [ANSWER_SHAPE] };
  const extra = unknownKeys(answer, ['fields'], 'answer');
  const answered = answer.fields;
  if (!isRecord(answered)) return { kind: 'refused', problems: [...extra, ANSWER_SHAPE] };
  const problems = [...extra, ...answeredProblems(answered, config, ticket)];
  return problems.length === 0
    ? { kind: 'accepted', proposal: proposalOf(answered, config) }
    : { kind: 'refused', problems };
}
