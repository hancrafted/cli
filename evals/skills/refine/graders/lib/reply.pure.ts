const REPLY_HINT_WORDS = ['skip', '1+2', 'own words'] as const;
const DECIDED_HEADING = /^[ \t]*[*#_ ]*Decided without asking/i;
const ROUND_PART = /^[ \t]*(?:\*\*|#{1,6}[ \t])/;
const RECOMMENDATION_WORD = /recommend/i;

const escaped = (text: string): string => text.replaceAll(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);

export const lastNonEmptyLine = (output: string): string =>
  output
    .split('\n')
    .filter((line) => line.trim() !== '')
    .at(-1)
    ?.trim() ?? '';

export const missingHintWords = (hint: string): string[] =>
  REPLY_HINT_WORDS.filter((word) => !hint.toLowerCase().includes(word));

export const isAsked = (output: string, id: string): boolean =>
  new RegExp(String.raw`^[ \t]*(?:\*\*|#{1,6}[ \t]+)?[ \t]*(?:❓\uFE0F?[ \t]*)?${escaped(id)}[ \t]*·`, 'mu').test(
    output,
  );

export function decidedItems(output: string, id: string): string[] {
  const lines = output.split('\n');
  const start = lines.findIndex((line) => DECIDED_HEADING.test(line));
  if (start < 0) return [];
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => ROUND_PART.test(line) || line.trim() === '---');
  const section = end < 0 ? rest : rest.slice(0, end);
  const mention = new RegExp(String.raw`\b${escaped(id)}\b`);
  return section.filter((line) => mention.test(line));
}

export const namesRecommendation = (item: string): boolean => RECOMMENDATION_WORD.test(item);

export function decisionLine(file: string, id: string): string | undefined {
  const mention = new RegExp(String.raw`\b${escaped(id)}\b`);
  return file.split('\n').find((line) => mention.test(line));
}
