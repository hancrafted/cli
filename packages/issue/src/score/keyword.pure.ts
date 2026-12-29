import type { FieldConfig } from '../config/config.types.ts';
import type { Ticket } from '../ticket/ticket.types.ts';
import type { Labels, ScoreSet } from './score.types.ts';

interface Rule {
  readonly field: FieldConfig;
  readonly words: ScoreSet['keywords'][string];
}

const SPECIAL = /[.*+?^${}()|[\]\\]/g;

const occurrences = (text: string, word: string): number =>
  text.match(new RegExp(`(?<![\\p{L}\\p{N}])${word.replace(SPECIAL, '\\$&')}(?![\\p{L}\\p{N}])`, 'giu'))?.length ?? 0;

function valuesFor(text: string, { field, words }: Rule): readonly string[] {
  const counted = Object.keys(field.values).map((value) => {
    const hits = (words[value] ?? []).reduce((sum, word) => sum + occurrences(text, word), 0);
    return { value, hits };
  });
  if (field.choose === 'one') {
    const most = Math.max(...counted.map(({ hits }) => hits));
    return counted
      .filter(({ hits }) => hits === most)
      .slice(0, 1)
      .map(({ value }) => value);
  }
  const hit = counted.filter(({ hits }) => hits > 0).map(({ value }) => value);
  return hit.length === 0 && field.choose === 'some-or-none' ? ['none'] : hit;
}

export function keywordLabels(
  ticket: Ticket,
  fields: Readonly<Record<string, FieldConfig>>,
  keywords: ScoreSet['keywords'],
): Labels {
  const text = `${ticket.title}\n${ticket.body}`;
  return Object.fromEntries(
    Object.entries(fields).map(([name, field]) => [name, valuesFor(text, { field, words: keywords[name] ?? {} })]),
  );
}
