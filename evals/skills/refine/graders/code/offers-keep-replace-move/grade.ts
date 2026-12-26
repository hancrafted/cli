import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { parseQuestions, recommendedOptions } from '../../lib/round.pure.ts';

const NEEDS_CONFIG = 'the assertion needs config.sections and config.untouched, lists of section titles';
const CHOICES = ['keep', 'replace', 'move'] as const;
const PREVIOUS = /previous refinement/i;
const RECOMMENDATION_START = /recommend/i;
const RECOMMENDED_KEEP = /keep\W*\(recommended\)|recommended:?\W*keep/i;
const CHANGES = /replace|move/i;

const stringsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

const clausesOf = (output: string): string[] => {
  const lines = output.split('\n');
  const start = lines.findIndex((line) => RECOMMENDATION_START.test(line));
  const recommended =
    start === -1
      ? []
      : lines
          .slice(start)
          .join('\n')
          .split(/[;\n]|(?<!\d)\.(?=\s)/);
  return [...recommended, ...lines.filter((line) => /\(recommended\)/i.test(line))];
};

const keptByQuestion = (output: string, title: string): boolean =>
  parseQuestions(output).some(
    (question) =>
      question.heading.toLowerCase().includes(title.toLowerCase()) &&
      recommendedOptions(question).some((option) => /keep/i.test(option)),
  );

const keeps = (clause: string): boolean =>
  /keep/i.test(clause) && (!CHANGES.test(clause) || RECOMMENDED_KEEP.test(clause));

const unitsOf = (output: string, title: string): string[] => {
  const lower = title.toLowerCase();
  return output.split('\n').filter((line) => line.toLowerCase().includes(lower));
};

const failureOf = (output: string, sections: readonly string[], untouched: readonly string[]): string | undefined => {
  const unlisted = sections.filter((title) => unitsOf(output, title).length === 0);
  if (unlisted.length > 0) return `no section choice is offered for ${unlisted.join(', ')}`;
  const missing = CHOICES.filter((choice) => !output.toLowerCase().includes(choice));
  if (missing.length > 0) return `the round offers no "${missing.join('", "')}" choice`;
  if (!PREVIOUS.test(output)) return 'the round never names Previous refinement as where moved text goes';
  const clauses = clausesOf(output);
  const unkept = untouched.filter(
    (title) =>
      !keptByQuestion(output, title) &&
      !clauses.some((clause) => clause.toLowerCase().includes(title.toLowerCase()) && keeps(clause)),
  );
  return unkept.length > 0 ? `${unkept.join(', ')} is not recommended keep` : undefined;
};

const grade: Grader = (output, { config }) => {
  const sections = stringsOf(config?.sections);
  const untouched = stringsOf(config?.untouched);

  const failure = failureOf(output, sections, untouched);

  if (sections.length === 0) return verdict(false, NEEDS_CONFIG);
  if (failure !== undefined) return verdict(false, failure);
  return verdict(true, `every section is a keep, replace or move choice and ${untouched.join(', ')} is keep`);
};

export default grade;
