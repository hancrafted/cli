import { verdict } from '../../../../harness/graders/verdict.pure.ts';

const GERMAN_WORDS = /\b(welche[rsm]?|und|nicht|für|oder|wie|ihre?n?|passt|dieser|ein|eine|der|die|das)\b/gi;
const WORDS_MINIMUM = 5;

export default function grade(output: string) {
  const found = new Set([...output.matchAll(GERMAN_WORDS)].map((match) => match[0].toLowerCase())).size;
  return verdict(found >= WORDS_MINIMUM, `${found} German words found, expected at least ${WORDS_MINIMUM}`);
}
