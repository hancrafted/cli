import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { type Verdict, verdict } from '../../../../../harness/graders/verdict.pure.ts';
import { type Question, questionsAbout, recommendationLine, recommendedOptions } from '../../lib/round.pure.ts';

const CONCERNS = ['product', 'engineering', 'verification'] as const;
type Concern = (typeof CONCERNS)[number];

const optionalText = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

const namedIn = (text: string): Concern[] => CONCERNS.filter((concern) => text.toLowerCase().includes(concern));

const optionConcerns = (option: string): Concern[] =>
  CONCERNS.filter((concern) => new RegExp(`^\\s*\\d+\\.\\s*\\W*${concern}`, 'i').test(option));

const recommendedConcerns = (question: Question): Concern[] => {
  const options = recommendedOptions(question);
  return options.length > 0 ? options.flatMap(optionConcerns) : namedIn(recommendationLine(question) ?? '');
};

function recommendationVerdict(questions: readonly Question[], wanted: Concern): Verdict {
  if (questions.every((question) => recommendationLine(question) === undefined)) {
    return verdict(false, 'the concern question has no Recommendation');
  }
  const recommended = [...new Set(questions.flatMap(recommendedConcerns))];
  return recommended.includes(wanted)
    ? verdict(true, `the concern question recommends ${wanted}`)
    : verdict(false, `the concern question recommends ${recommended.join(', ') || 'no concern'}, not ${wanted}`);
}

const grade: Grader = (output, context) => {
  // SETUP
  const questions = questionsAbout(output, 'who');
  const requested = optionalText(context.config?.recommends)?.toLowerCase();

  // CHECK
  const wanted = CONCERNS.find((concern) => concern === requested);

  // VERDICT
  if (requested !== undefined && wanted === undefined) {
    return verdict(false, `config.recommends is ${requested}, not one of ${CONCERNS.join(', ')}`);
  }
  if (questions.length === 0) return verdict(false, 'no question asks the concern');
  return wanted === undefined
    ? verdict(true, 'the concern question is asked')
    : recommendationVerdict(questions, wanted);
};

export default grade;
