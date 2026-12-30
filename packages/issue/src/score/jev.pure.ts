import type { AgentUsage } from '@hancrafted/kernel';
import type { FieldConfig } from '../config/config.types.ts';
import { isRecord, valueAt } from '../config/shape.pure.ts';
import type { TicketText } from '../ticket/ticket.types.ts';
import type { Classification } from './classifier.types.ts';
import type { JevQuestion, Questions } from './jev.types.ts';

export const JEV_MODEL = 'typesafe/jev-1.16.0';

const NAMED_FROM = 0.5;

const stateOf = ({ title, body, comments }: TicketText): string =>
  [title, body, ...comments.map((comment) => comment.text)].join('\n\n');

function questionsFor(name: string, { meaning, choose, values }: FieldConfig): readonly JevQuestion[] {
  if (choose === 'one') {
    const criteria = Object.fromEntries(Object.entries(values).map(([value, each]) => [value, each.meaning]));
    return [{ name, body: { type: 'choice', instructions: meaning, criteria } }];
  }
  return Object.entries(values).map(([value, each]) => ({
    name,
    value,
    body: { type: 'noul', instructions: `${meaning}\nDoes "${value}" apply? It applies to: ${each.meaning}` },
  }));
}

export function questionsOf(fields: Readonly<Record<string, FieldConfig>>): Questions {
  const questions = Object.entries(fields).flatMap(([name, field]) => questionsFor(name, field));
  return new Map(questions.map((question, index) => [`q${index}`, question]));
}

export function requestBody(ticket: TicketText, questions: Questions): string {
  const asked = Object.fromEntries([...questions].map(([id, question]) => [id, question.body]));
  return JSON.stringify({ model: JEV_MODEL, state: stateOf(ticket), questions: asked });
}

function namedByProbability({ value = '' }: JevQuestion, answer: unknown): readonly string[] | string {
  const probability = valueAt(answer, 'noul');
  if (typeof probability !== 'number' || probability < 0 || probability > 1) return 'Jev gave no probability';
  return probability >= NAMED_FROM ? [value] : [];
}

function valuesOf(question: JevQuestion, answer: unknown): readonly string[] | string {
  if (valueAt(answer, 'type') === 'refusal') return 'Jev refused to answer';
  if (question.body.type === 'noul') return namedByProbability(question, answer);
  const choice = valueAt(answer, 'choice');
  const known = typeof choice === 'string' && Object.hasOwn(question.body.criteria ?? {}, choice);
  return known ? [choice] : 'Jev gave no choice that the field has';
}

function usageOf(document: unknown): AgentUsage | undefined {
  const usage = valueAt(document, 'usage');
  if (!isRecord(usage)) return undefined;
  const { input_tokens: input, output_tokens: output } = usage;
  return {
    ...(typeof input === 'number' ? { inputTokens: input } : {}),
    ...(typeof output === 'number' ? { outputTokens: output } : {}),
  };
}

interface Asked {
  readonly fields: Readonly<Record<string, FieldConfig>>;
  readonly questions: Questions;
}

export function classificationOf(document: unknown, { fields, questions }: Asked): Classification {
  const usage = usageOf(document);
  const spent = usage === undefined ? {} : { usage };
  const answered = [...questions].map(([id, question]) => ({
    name: question.name,
    values: valuesOf(question, valueAt(valueAt(document, 'answers'), id)),
  }));
  const problems = answered.flatMap(({ values }) => (typeof values === 'string' ? [values] : []));
  if (problems.length > 0) return { kind: 'refused', ...spent, problems: [...new Set(problems)] };
  const labels = Object.entries(fields).map(([name, { choose }]) => {
    const named = answered.filter((each) => each.name === name).flatMap((each) => each.values as readonly string[]);
    return [name, named.length === 0 && choose === 'some-or-none' ? ['none'] : named] as const;
  });
  return { kind: 'answered', ...spent, labels: Object.fromEntries(labels) };
}
