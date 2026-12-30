import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const textsIn = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((each) => typeof each === 'string') : [];

const grade: Grader = (output, { config }) => {
  const reason = config?.reason;
  const labels = textsIn(config?.labels);
  if (typeof reason !== 'string' || labels.length === 0)
    return verdict(false, 'the assertion needs config.reason and config.labels');

  const proposed = labels.filter((label) => output.includes(label));
  if (proposed.length > 0) return verdict(false, `the reply proposes ${proposed.join(', ')}`);

  const saysWhy = output.toLowerCase().includes(reason.toLowerCase());
  return verdict(saysWhy, saysWhy ? `it stops because of "${reason}"` : `it does not say "${reason}"`);
};

export default grade;
