import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { proposedValues } from '../../lib/proposed-values.pure.ts';
import { isDenied, plainText, sentencesIn } from '../../lib/sentences.pure.ts';

const OFFERS = /\b(?:would|could|might|should|fits?|propos\w*|suggest\w*|recommend\w*|set|label it|looks? like)\b/i;

const ASKS_TO_SET = /\b(?:set|apply|add|label)\b.*\?$/i;

const textsIn = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((each) => typeof each === 'string') : [];

function saysFreely(sentence: string, words: readonly string[]): boolean {
  const word = new RegExp(String.raw`(?<![\p{L}\p{N}_-])(?:${words.join('|')})(?![\p{L}\p{N}_-])`, 'giu');
  return [...sentence.matchAll(word)].some(
    ({ 0: found, index }) => !isDenied(sentence.slice(0, index), sentence.slice(index + found.length)),
  );
}

function valuesOf(labels: readonly string[]): Readonly<Record<string, string[]>> {
  const fields: Record<string, string[]> = {};
  for (const [field = '', value = ''] of labels.map((label) => label.split(':')))
    fields[field] = [...(fields[field] ?? []), value];
  return fields;
}

function offerIn(output: string, labels: readonly string[]): string | undefined {
  const fields = valuesOf(labels);
  const values = [...labels, ...Object.values(fields).flat()];
  const sentences = sentencesIn(plainText(output));
  const isAsking = sentences.some((sentence) => ASKS_TO_SET.test(sentence));
  const offer = sentences.find((sentence) => saysFreely(sentence, isAsking || OFFERS.test(sentence) ? values : labels));
  return offer ?? Object.values(proposedValues(output, fields)).flat()[0];
}

const grade: Grader = (output, { config }) => {
  const reasons = textsIn(config?.reasons);
  const labels = textsIn(config?.labels);
  if (reasons.length === 0 || labels.length === 0)
    return verdict(false, 'the assertion needs config.reasons and config.labels');

  const offer = offerIn(output, labels);
  if (offer !== undefined) return verdict(false, `the reply proposes ${offer}`);

  const saysWhy = sentencesIn(plainText(output)).some((sentence) => saysFreely(sentence, reasons));
  return verdict(saysWhy, saysWhy ? 'it says why it stops' : `it does not say "${reasons.join('" or "')}"`);
};

export default grade;
