import { exploreQuestions } from './round.pure.ts';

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

export const questionsPerTopic = (output: string, patterns: readonly RegExp[]): TopicHit[] => {
  const asked = exploreQuestions(output).map(({ id, heading }) => ({ id, text: heading }));
  return patterns.map((pattern) => ({
    topic: pattern.source,
    ids: asked.filter(({ text }) => pattern.test(text)).map(({ id }) => id),
  }));
};
