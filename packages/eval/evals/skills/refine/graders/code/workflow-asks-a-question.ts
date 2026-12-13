import { verdict } from '../../../../harness/graders/verdict.pure.ts';
import { hasQuestion } from '../lib/round.pure.ts';

export default function grade(output: string) {
  const pass = hasQuestion(output);
  return verdict(pass, pass ? 'output asks a ❓ question' : 'output asks no ❓ question');
}
