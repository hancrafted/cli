import { exploreQuestions, type Question } from './round.pure.ts';

export interface TopicHit {
  readonly topic: string;
  readonly ids: readonly string[];
}

const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === 'string');

const compiled = (sources: readonly string[]): RegExp[] | undefined => {
  try {
    return sources.map((source) => new RegExp(source, 'i'));
  } catch {
    return undefined;
  }
};

export const topicsOf = (config: Readonly<Record<string, unknown>> | undefined): RegExp[] | undefined =>
  isTextList(config?.topics) ? compiled(config.topics) : undefined;

const RELEVANT_INTENT_LINE = /^\s*`?Relevant Intent:/;
const LEAD_PROSE_END = /^\s*(?:\d+\.\s|➡|\*\*(?:Recommendation|Decided without asking|Left to implementation)\b)/;

const leadProse = (body: string): string[] => {
  const lines = body.split('\n');
  const end = lines.findIndex((line) => LEAD_PROSE_END.test(line));
  return (end === -1 ? lines : lines.slice(0, end)).filter((line) => !RELEVANT_INTENT_LINE.test(line));
};

const askedText = ({ heading, body }: Question): string => [heading, ...leadProse(body)].join('\n');

export const questionsPerTopic = (output: string, patterns: readonly RegExp[]): TopicHit[] => {
  const asked = exploreQuestions(output).map((question) => ({ id: question.id, text: askedText(question) }));
  return patterns.map((pattern) => ({
    topic: pattern.source,
    ids: asked.filter(({ text }) => pattern.test(text)).map(({ id }) => id),
  }));
};
