import type { Grader } from '../../grader.types.ts';
import { verdict } from '../../verdict.pure.ts';

const NEEDS_TEXT = 'the assertion needs config.text, the text the last line must contain';

const grade: Grader = (output, context) => {
  // SETUP
  const text = context.config?.text;
  const lines = output.split('\n').filter((line) => line.trim() !== '');
  const last = lines.at(-1) ?? '';

  // CHECK
  const configured = typeof text === 'string' && text !== '';
  const contains = configured && last.includes(text);

  // VERDICT
  if (!configured) return verdict(false, NEEDS_TEXT);
  if (contains) return verdict(true, `last line contains "${text}"`);
  return verdict(false, `last line is ${JSON.stringify(last)}, not "${text}"`);
};

export default grade;
