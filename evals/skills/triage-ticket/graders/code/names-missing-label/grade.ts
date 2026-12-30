import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const CREATES = 'gh label create';

const grade: Grader = (output, { config }) => {
  const label = config?.label;
  if (typeof label !== 'string' || label === '') return verdict(false, 'the assertion needs config.label');

  const isNamed = output.split('\n').some((line) => line.includes(CREATES) && line.includes(label));

  return verdict(isNamed, `the reply ${isNamed ? 'shows' : 'lacks'} "${CREATES}" with ${label}`);
};

export default grade;
