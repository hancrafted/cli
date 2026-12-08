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

export const questionsAbout = (output: string, topic: Topic): Question[] =>
  parseQuestions(output).filter((question) => TOPICS[topic].test(question.heading));
