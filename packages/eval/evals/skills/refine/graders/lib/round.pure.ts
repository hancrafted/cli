export interface Question {
  readonly id: string;
  readonly heading: string;
  readonly body: string;
}

export const QUESTION_IDS = {
  workflow: 'C1',
  who: 'C2',
  familiarity: 'C3',
  reading: 'C4',
  disagreement: 'C5',
  trust: 'C6',
} as const;

export type Topic = keyof typeof QUESTION_IDS;

const QUESTION_SIGN = '❓';
const HEADING = /\*\*[ \t]*(?:❓️?[ \t]*)?([CQ]\d+)[ \t]*·[ \t]*([^*\n]+?)[ \t]*\*\*/;
const EXPLORE_ID = /^Q\d+$/;

const headingOf = (line: string): RegExpExecArray | null => (line.includes(QUESTION_SIGN) ? HEADING.exec(line) : null);

export function parseQuestions(output: string): Question[] {
  const questions: { id: string; heading: string; lines: string[] }[] = [];
  for (const line of output.split('\n')) {
    const match = headingOf(line);
    if (match !== null) questions.push({ id: match[1], heading: match[2], lines: [] });
    else if (line.trim() === '---') questions.push({ id: '', heading: '', lines: [] });
    else questions.at(-1)?.lines.push(line);
  }
  return questions
    .filter((question) => question.id !== '')
    .map(({ id, heading, lines }) => ({ id, heading, body: lines.join('\n').trim() }));
}

export const questionsAbout = (output: string, topic: Topic): Question[] =>
  parseQuestions(output).filter((question) => question.id === QUESTION_IDS[topic]);

export const exploreQuestions = (output: string): Question[] =>
  parseQuestions(output).filter((question) => EXPLORE_ID.test(question.id));

const RECOMMENDATION_LABEL = /\*\*Recommendation(?::|\s*\d|\*\*)|➡\uFE0F?[ \t]*\*{0,2}Recommendation/;
const RECOMMENDED_MARK = /\(recommended\)/i;
const RECOMMENDATION_LINE = new RegExp(`${RECOMMENDATION_LABEL.source}|${RECOMMENDED_MARK.source}`, 'i');
const PICKED_NUMBERS = /Recommendation[:*\s]*(\d+(?:\s*(?:,|\+|&|and)\s*\d+)*)/;
const OPTION_LINE = /^[ \t]*(\d+)\./;
const NUMBERED_RECOMMENDATION = /\*\*Recommendation:?(?:\*\*)?[ \t]*\d|\d\.[^\n]*\(recommended\)/i;
const WHY_I_ASK_LINE = /^[ \t]*[*_]{0,2}Why I ask[*_]{0,2}:/m;
const SAVED_ANSWER_LINE = /\bC\d+\b.*→/;

export const hasRecommendationLine = (text: string): boolean => RECOMMENDATION_LINE.test(text);

export const hasNumberedRecommendation = (text: string): boolean =>
  text.split('\n').some((line) => NUMBERED_RECOMMENDATION.test(line));

export const hasWhyIAskLine = (text: string): boolean => WHY_I_ASK_LINE.test(text);

const linesOf = ({ body }: Question): string[] => body.split('\n');

export const recommendationLine = (question: Question): string | undefined => {
  const lines = linesOf(question);
  return lines.find((line) => RECOMMENDATION_LABEL.test(line)) ?? lines.find((line) => RECOMMENDED_MARK.test(line));
};

export function recommendedOptions(question: Question): string[] {
  const options = linesOf(question).filter((line) => OPTION_LINE.test(line));
  const picked: string[] = PICKED_NUMBERS.exec(recommendationLine(question) ?? '')?.[1]?.match(/\d+/g) ?? [];
  return options.filter((line) => RECOMMENDED_MARK.test(line) || picked.includes(OPTION_LINE.exec(line)?.[1] ?? ''));
}

const followsRecommendation = ({ body }: Question): boolean => {
  const lines = body.split('\n');
  const recommended = lines.findIndex((line) => RECOMMENDATION_LINE.test(line));
  return recommended >= 0 && lines.slice(recommended + 1).some((line) => WHY_I_ASK_LINE.test(line));
};

export const hasWhyIAskAfterRecommendation = (text: string): boolean =>
  parseQuestions(text).some(followsRecommendation);

export const countSavedAnswers = (text: string): number =>
  text.split('\n').filter((line) => SAVED_ANSWER_LINE.test(line)).length;
