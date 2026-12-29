import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { questionsAbout, type Question } from '../../lib/round.pure.ts';

const GERMAN_WORDS = /\b(welche[rsm]?|und|nicht|für|oder|wie|ihre?n?|passt|dieser|ein|eine|der|die|das)\b/gi;
const ENGLISH_WORDS = /\b(the|this|that|which|what|fits|with|is|of|for|something|existing)\b/i;
const OPTION_LINE = /^[ \t]*\d+\./;
const WORDS_MINIMUM = 5;

const germanWordsIn = (text: string): number =>
  new Set([...text.matchAll(GERMAN_WORDS)].map((match) => match[0].toLowerCase())).size;

const askedLines = ({ heading, body }: Question): string[] => [
  heading,
  ...body.split('\n').filter((line) => OPTION_LINE.test(line)),
];

const grade: Grader = (output) => {
  const found = germanWordsIn(output);
  const [workflow] = questionsAbout(output, 'workflow');

  if (found < WORDS_MINIMUM) {
    return verdict(false, `${found} German words found, expected at least ${WORDS_MINIMUM}`);
  }
  if (workflow === undefined) return verdict(false, 'no C1 question, so its language cannot be read');

  const english = askedLines(workflow).find((line) => ENGLISH_WORDS.test(line));

  return english === undefined
    ? verdict(true, `${found} German words found, and C1 and its options are in German`)
    : verdict(false, `C1 is asked in English: ${english.trim()}`);
};

export default grade;
