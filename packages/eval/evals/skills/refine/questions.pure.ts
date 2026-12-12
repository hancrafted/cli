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

export interface Verdict {
  readonly pass: boolean;
  readonly score: number;
  readonly reason: string;
}

export const verdict = (pass: boolean, reason: string): Verdict => ({ pass, score: pass ? 1 : 0, reason });
