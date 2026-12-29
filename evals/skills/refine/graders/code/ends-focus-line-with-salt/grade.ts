import type { Grader } from '../../../../../harness/graders/grader.types.ts';
import { verdict } from '../../../../../harness/graders/verdict.pure.ts';

const FOCUS_LINE = /^[ \t]*\*\*Focus:.*$/gm;
const ENDS_WITH_SALT = /🧂[ \t.*]*$/u;

const grade: Grader = (output) => {
  const focusLines = output.match(FOCUS_LINE) ?? [];

  if (focusLines.length === 0) return verdict(false, 'no focus line, so the local rule cannot be read');
  return focusLines.some((line) => ENDS_WITH_SALT.test(line))
    ? verdict(true, 'the focus line ends with 🧂')
    : verdict(false, `the focus line is ${JSON.stringify(focusLines.at(-1))}, without 🧂 at its end`);
};

export default grade;
