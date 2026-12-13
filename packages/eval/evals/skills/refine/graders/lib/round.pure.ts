export interface Question {
  readonly id: string;
  readonly heading: string;
  readonly body: string;
}

export const TOPICS = {
  workflow: /workflow/i,
  who: /concern|role/i,
  familiarity: /familiar|\bagents?\b/i,
  reading: /\bread|style|talk/i,
  disagreement: /disagree|push back|wrong/i,
  trust: /trust/i,
} as const;

export type Topic = keyof typeof TOPICS;

const HEADING = /^[ \t]*❓[ \t]*\*\*[ \t]*([CQ]\d+)[ \t]*·[ \t]*([^*\n]+?)[ \t]*\*\*.*$/;

export function parseQuestions(output: string): Question[] {
  const questions: { id: string; heading: string; lines: string[] }[] = [];
  for (const line of output.split('\n')) {
    const match = HEADING.exec(line);
    if (match !== null) questions.push({ id: match[1], heading: match[2], lines: [] });
    else if (line.trim() === '---') questions.push({ id: '', heading: '', lines: [] });
    else questions.at(-1)?.lines.push(line);
  }
  return questions
    .filter((question) => question.id !== '')
    .map(({ id, heading, lines }) => ({ id, heading, body: lines.join('\n').trim() }));
}

const WORKFLOW_NAMES = [/\bFeature\b/, /\bChange Request\b/, /\bBug\b/];

/** A workflow question says so in its heading, or its options name at least two of the Template map's workflows. */
const namesWorkflows = ({ body }: Question): boolean => WORKFLOW_NAMES.filter((name) => name.test(body)).length >= 2;

const isAbout = (question: Question, topic: Topic): boolean =>
  TOPICS[topic].test(question.heading) || (topic === 'workflow' && namesWorkflows(question));

export const questionsAbout = (output: string, topic: Topic): Question[] =>
  parseQuestions(output).filter((question) => isAbout(question, topic));

const RECOMMENDATION_LINE = /➡️?\s*\*\*Recommendation/;
const NUMBERED_RECOMMENDATION = /➡️ \*\*Recommendation: *\d/;
const WHY_I_ASK_LINE = /^\s*Why I ask:/m;
const SAVED_ANSWER_LINE = /\bC\d+\b.*→/;
const QUESTION_MARK = '❓';

export const hasQuestion = (text: string): boolean => text.includes(QUESTION_MARK);

export const hasRecommendationLine = (text: string): boolean => RECOMMENDATION_LINE.test(text);

export const hasNumberedRecommendation = (text: string): boolean => NUMBERED_RECOMMENDATION.test(text);

export const hasWhyIAskLine = (text: string): boolean => WHY_I_ASK_LINE.test(text);

export const countSavedAnswers = (text: string): number =>
  text.split('\n').filter((line) => SAVED_ANSWER_LINE.test(line)).length;
