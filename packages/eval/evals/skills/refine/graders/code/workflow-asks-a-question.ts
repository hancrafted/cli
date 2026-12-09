import { verdict } from '../../questions.pure.ts';
import { QUESTION_MARK } from './workflow-lines.pure.ts';

export default function grade(output: string) {
  const pass = output.includes(QUESTION_MARK);
  return verdict(pass, pass ? `output asks a ${QUESTION_MARK} question` : `output asks no ${QUESTION_MARK} question`);
}
