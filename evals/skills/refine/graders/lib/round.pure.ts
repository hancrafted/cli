export interface Question {
  readonly id: string;
  readonly heading: string;
  readonly body: string;
}

export const QUESTION_IDS = {
  workflow: 'C1',
  concerns: 'C2',
  familiarity: 'C3',
  reading: 'C4',
  disagreement: 'C5',
  trust: 'C6',
} as const;

export type Topic = keyof typeof QUESTION_IDS;

const QUESTION_SIGN = '❓';
const SIGNED_BOLD_HEADING = /\*\*[ \t]*(?:❓️?[ \t]*)?([CQ]\d+)[ \t]*·[ \t]*([^*\n]+?)[ \t]*\*\*/;
const BARE_BOLD_HEADING = /^[ \t]*\*\*[ \t]*([CQ]\d+)[ \t]*·[ \t]*([^*\n]+?)[ \t]*\*\*(?:[ \t]+\([^\n()]+\))?[ \t]*$/;
const MARKDOWN_HEADING = /^[ \t]*#{1,6}[ \t]+(?:❓️?[ \t]*)?([CQ]\d+)[ \t]*·[ \t]*(\S.*?)[ \t]*$/;
const LISTED_QUESTION = /^[ \t]*-[ \t]+\*\*(Q\d+),[ \t]+([^*\n]+):\*\*[ \t]*(\S.*)$/;
const EXPLORE_ID = /^Q\d+$/;

const headingOf = (line: string): RegExpExecArray | null =>
  (line.includes(QUESTION_SIGN) ? SIGNED_BOLD_HEADING.exec(line) : null) ??
  BARE_BOLD_HEADING.exec(line) ??
  MARKDOWN_HEADING.exec(line) ??
  LISTED_QUESTION.exec(line);

export function parseQuestions(output: string): Question[] {
  const questions: { id: string; heading: string; lines: string[] }[] = [];
  for (const line of output.split('\n')) {
    const match = headingOf(line);
    if (match !== null) questions.push({ id: match[1], heading: match[2], lines: match[3] ? [match[3]] : [] });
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

const BOLD_RECOMMENDATION = String.raw`\*\*Recommendation(?::|\s*\d|\*\*)`;
const ARROW_RECOMMENDATION = String.raw`➡\uFE0F?[ \t]*\*{0,2}Recommendation`;
const BOLD_RECOMMENDED = String.raw`\*\*Recommended:`;
const SPOKEN_RECOMMENDATION = String.raw`\bI recommend[ \t]+(?:option[ \t]+)?\d`;
const RECOMMENDATION_LABEL = new RegExp(
  [BOLD_RECOMMENDATION, ARROW_RECOMMENDATION, BOLD_RECOMMENDED, SPOKEN_RECOMMENDATION].join('|'),
  'i',
);
const RECOMMENDED_MARK = /\(recommended\)/i;
const PICKED_NUMBERS = /Recommendation[:*\s]*(\d+(?:\s*(?:,|\+|&|and)\s*\d+)*)/i;
const OPTION_LINE = /^[ \t]*(\d+)\./;
const NUMBERED_RECOMMENDATION = /\*\*Recommendation:?(?:\*\*)?[ \t]*\d|\d\.[^\n]*\(recommended\)/i;
const WHY_I_ASK_LINE = /^[ \t]*(?:💡[ \t]*)?[*_]{0,2}Why I ask[*_]{0,2}:/m;
const SAVED_ANSWER_LINE = /\bC\d+\b.*→/;
const GUESS_LINE = /^[ \t]*➡\uFE0F?[ \t]*\*\*Guess(?::|\*\*:)/mu;
const HYPOTHESIS_LINE = /^[ \t]*[*_]{0,2}HYPOTHESIS[*_]{0,2}:/m;

export const hasGuessLine = (text: string): boolean => GUESS_LINE.test(text);

export const hasHypothesisLine = (text: string): boolean => HYPOTHESIS_LINE.test(text);

export const hasRecommendationLine = (text: string): boolean =>
  RECOMMENDATION_LABEL.test(text) || RECOMMENDED_MARK.test(text);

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

const followsRecommendation = (question: Question): boolean => {
  const lines = linesOf(question);
  const recommendation = recommendationLine(question);
  const recommended = lines.findIndex((line) => line === recommendation);
  const next = lines.slice(recommended + 1).find((line) => line.trim() !== '');
  return recommended >= 0 && next !== undefined && WHY_I_ASK_LINE.test(next);
};

export const hasWhyIAskUnderRecommendation = (text: string): boolean =>
  parseQuestions(text).some(followsRecommendation);

export const countSavedAnswers = (text: string): number =>
  text.split('\n').filter((line) => SAVED_ANSWER_LINE.test(line)).length;
